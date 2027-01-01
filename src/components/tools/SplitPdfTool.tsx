import React, {useRef, useState} from 'react';
import {Archive, Download, FileText, RotateCcw, Share2} from 'lucide-react';
import JSZip from 'jszip';
import {PDFDocument} from 'pdf-lib';
import {useApp} from '../../context/AppContext';
import {
  downloadBlob,
  formatBytes,
  parsePageRangeGroups,
  shareOrDownloadBlob,
  stripExtension,
  validatePdfFile,
} from '../../lib/fileUtils';
import {loadPdfDocument, PdfLoadError, renderPdfPageToDataUrl} from '../../lib/pdfjs';
import {FileDropzone} from '../common/FileDropzone';
import {ProgressOverlay} from '../common/ProgressOverlay';
import {ToolShell} from '../common/ToolShell';

type SplitMode = 'ranges' | 'everyN' | 'allSingle';

interface SplitOutput {
  name: string;
  blob: Blob;
  pageLabel: string;
  pageCount: number;
}

export const SplitPdfTool: React.FC = () => {
  const {t, addRecentFile} = useApp();
  const [file, setFile] = useState<File | null>(null);
  const [pageCount, setPageCount] = useState(0);
  const [thumbs, setThumbs] = useState<string[]>([]);
  const [mode, setMode] = useState<SplitMode>('ranges');
  const [rangeInput, setRangeInput] = useState('1-1');
  const [everyN, setEveryN] = useState(2);
  const [outputs, setOutputs] = useState<SplitOutput[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [progress, setProgress] = useState({active: false, value: 0, message: ''});
  const abortRef = useRef<AbortController | null>(null);

  const handleSelectFile = async (files: File[]) => {
    const selected = files[0];
    if (!selected) return;
    setError(null);
    setWarning(null);
    setOutputs([]);
    setThumbs([]);

    const check = await validatePdfFile(selected);
    if (!check.valid) {
      setError(t[check.errorKey as keyof typeof t] as string);
      return;
    }
    if (check.warningKey) setWarning(t[check.warningKey as keyof typeof t] as string);

    try {
      const bytes = await selected.arrayBuffer();
      const doc = await loadPdfDocument(bytes);
      const count = doc.numPages;
      setPageCount(count);
      setFile(selected);
      setRangeInput(count > 1 ? `1-${Math.ceil(count / 2)}, ${Math.ceil(count / 2) + 1}-${count}` : '1');

      // Render up to first 12 thumbnails quickly for visual reference
      const previewLimit = Math.min(count, 12);
      const nextThumbs: string[] = [];
      for (let p = 1; p <= previewLimit; p++) {
        nextThumbs.push(await renderPdfPageToDataUrl(doc, p, 0.3));
      }
      setThumbs(nextThumbs);
      await doc.destroy();
    } catch (err) {
      if (err instanceof PdfLoadError) {
        if (err.kind === 'password_required') setError(t.errEncryptedPdf);
        else if (err.kind === 'corrupted') setError(t.errCorruptedPdf);
        else setError(err.message);
      } else {
        setError(t.errGeneric);
      }
    }
  };

  const handleSplit = async () => {
    if (!file) return;
    setError(null);

    let groups: number[][] = [];
    if (mode === 'ranges') {
      const parsed = parsePageRangeGroups(rangeInput, pageCount);
      if (parsed.error || parsed.groups.length === 0) {
        setError(t.split.invalidRange);
        return;
      }
      groups = parsed.groups;
    } else if (mode === 'everyN') {
      const step = Math.max(1, Math.min(pageCount, Math.floor(everyN)));
      for (let start = 1; start <= pageCount; start += step) {
        const g: number[] = [];
        for (let p = start; p < start + step && p <= pageCount; p++) g.push(p);
        groups.push(g);
      }
    } else {
      for (let p = 1; p <= pageCount; p++) groups.push([p]);
    }

    const controller = new AbortController();
    abortRef.current = controller;
    setProgress({active: true, value: 10, message: t.processing});

    try {
      const srcBytes = await file.arrayBuffer();
      const srcDoc = await PDFDocument.load(srcBytes);
      const base = stripExtension(file.name);
      const created: SplitOutput[] = [];

      const usedNames = new Map<string, number>();

      for (let i = 0; i < groups.length; i++) {
        if (controller.signal.aborted) throw new Error('CANCELLED');
        const group = groups[i];
        setProgress({
          active: true,
          value: Math.round(((i + 0.5) / groups.length) * 90),
          message: `${t.processing} (${i + 1}/${groups.length})`,
        });

        const outDoc = await PDFDocument.create();
        const zeroBased = group.map((n) => n - 1);
        const copied = await outDoc.copyPages(srcDoc, zeroBased);
        copied.forEach((p) => outDoc.addPage(p));

        const outBytes = await outDoc.save();
        const blob = new Blob([new Uint8Array(outBytes)], {type: 'application/pdf'});
        const pageLabel = group.length === 1 ? `p${group[0]}` : `p${group[0]}-${group[group.length - 1]}`;
        const rawName = `${base}_${pageLabel}.pdf`;
        const seen = usedNames.get(rawName) || 0;
        usedNames.set(rawName, seen + 1);
        const uniqueName = seen === 0 ? rawName : `${base}_${pageLabel}_${seen + 1}.pdf`;
        created.push({
          name: uniqueName,
          blob,
          pageLabel,
          pageCount: group.length,
        });
      }

      setOutputs(created);
      if (created.length === 1) {
        await addRecentFile({
          name: created[0].name,
          toolId: 'split-pdf',
          mimeType: 'application/pdf',
          size: created[0].blob.size,
          pageCount: created[0].pageCount,
          blob: created[0].blob,
        });
      }
    } catch (err: unknown) {
      if ((err as Error)?.message === 'CANCELLED') setError(t.errCancelled);
      else if ((err as Error)?.message?.toLowerCase().includes('encrypted')) setError(t.errEncryptedPdf);
      else setError(t.errGeneric);
    } finally {
      setProgress({active: false, value: 0, message: ''});
      abortRef.current = null;
    }
  };

  const handleDownloadAllZip = async () => {
    if (!file || outputs.length === 0) return;
    setError(null);
    setProgress({active: true, value: 30, message: t.processing});
    try {
      const zip = new JSZip();
      outputs.forEach((o) => zip.file(o.name, o.blob));
      const zipBlob = await zip.generateAsync({type: 'blob'});
      const zipName = `${stripExtension(file.name)}_split.zip`;
      downloadBlob(zipBlob, zipName);
      await addRecentFile({
        name: zipName,
        toolId: 'split-pdf',
        mimeType: 'application/zip',
        size: zipBlob.size,
        pageCount: pageCount,
        blob: zipBlob,
      });
    } catch {
      setError(t.errGeneric);
    } finally {
      setProgress({active: false, value: 0, message: ''});
    }
  };

  const resetAll = () => {
    setFile(null);
    setPageCount(0);
    setThumbs([]);
    setOutputs([]);
    setError(null);
    setWarning(null);
  };

  return (
    <ToolShell toolId="split-pdf" error={error} warning={warning}>
      {!file ? (
        <FileDropzone
          accept="application/pdf,.pdf"
          label={t.selectPdf}
          onFilesSelected={(f) => {
            void handleSelectFile(f);
          }}
        />
      ) : (
        <>
          <div className="rounded-2xl border border-[#EDE8FF] dark:border-[#2C2552] bg-white dark:bg-[#1B1636] p-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <FileText className="w-5 h-5 text-red-600 dark:text-red-400 shrink-0" />
              <div className="min-w-0">
                <p className="text-sm font-bold text-slate-900 dark:text-white truncate">{file.name}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  {formatBytes(file.size)} · {pageCount} {t.pages}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={resetAll}
              className="min-h-[40px] px-3 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{t.reset}</span>
            </button>
          </div>

          {thumbs.length > 0 && (
            <div className="flex gap-2.5 overflow-x-auto pb-1">
              {thumbs.map((src, i) => (
                <div
                  key={i}
                  className="shrink-0 w-20 rounded-xl border border-[#EDE8FF] dark:border-[#2C2552] bg-white dark:bg-[#1B1636] p-1.5 text-center"
                >
                  <img src={src} alt={`${t.page} ${i + 1}`} className="w-full h-24 object-contain rounded" />
                  <span className="mt-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-400 tabular-nums">
                    {i + 1}
                  </span>
                </div>
              ))}
            </div>
          )}

          <div className="rounded-2xl border border-[#EDE8FF] dark:border-[#2C2552] bg-white dark:bg-[#1B1636] p-4 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {(
                [
                  {id: 'ranges', label: t.split.modeRanges},
                  {id: 'everyN', label: t.split.modeEveryN},
                  {id: 'allSingle', label: t.split.modeAllSingle},
                ] as {id: SplitMode; label: string}[]
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setMode(opt.id)}
                  className={`min-h-[44px] px-3 rounded-xl text-xs font-semibold border transition ${
                    mode === opt.id
                      ? 'bg-[#5B3DF5] text-white border-[#5B3DF5] shadow-sm shadow-[#5B3DF5]/25'
                      : 'border-[#EDE8FF] dark:border-slate-700 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {mode === 'ranges' && (
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  {t.split.rangeLabel} (1–{pageCount})
                </label>
                <input
                  type="text"
                  value={rangeInput}
                  onChange={(e) => setRangeInput(e.target.value)}
                  placeholder={t.split.rangePlaceholder}
                  className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
                />
                <p className="text-xs text-slate-500 dark:text-slate-400">{t.split.rangeHelp}</p>
              </div>
            )}

            {mode === 'everyN' && (
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  {t.split.everyNLabel}
                </label>
                <input
                  type="number"
                  min={1}
                  max={Math.max(1, pageCount)}
                  value={everyN}
                  onChange={(e) => setEveryN(Math.max(1, Number(e.target.value) || 1))}
                  className="w-36 min-h-[46px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-white tabular-nums"
                />
              </div>
            )}
          </div>

          <ProgressOverlay
            active={progress.active}
            progress={progress.value}
            message={progress.message}
            onCancel={() => abortRef.current?.abort()}
          />

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={progress.active}
              onClick={() => {
                void handleSplit();
              }}
              className="min-h-[48px] px-6 rounded-xl bg-[#5B3DF5] text-white text-sm font-bold hover:bg-[#4F32E0] active:scale-[0.98] transition disabled:opacity-50 whitespace-nowrap"
            >
              {t.split.splitNow}
            </button>

            {outputs.length > 1 && (
              <button
                type="button"
                onClick={() => {
                  void handleDownloadAllZip();
                }}
                className="min-h-[48px] px-5 rounded-xl bg-[#5B3DF5] text-white shadow-sm shadow-[#5B3DF5]/25 text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap"
              >
                <Archive className="w-4 h-4" />
                <span>
                  {t.downloadAllZip} ({outputs.length})
                </span>
              </button>
            )}
          </div>

          {outputs.length > 0 && (
            <div className="rounded-2xl border border-emerald-200 dark:border-emerald-900/60 bg-white dark:bg-[#1B1636] divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
              {outputs.map((out) => (
                <div key={out.name} className="px-4 py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">{out.name}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {formatBytes(out.blob.size)} · {out.pageCount} {t.pages}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => downloadBlob(out.blob, out.name)}
                      className="min-h-[40px] px-3.5 rounded-xl bg-[#5B3DF5] text-white text-xs font-semibold hover:bg-[#4F32E0] inline-flex items-center gap-1.5"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>{t.download}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        void shareOrDownloadBlob(out.blob, out.name);
                      }}
                      aria-label={t.share}
                      className="min-h-[40px] min-w-[40px] rounded-xl border border-[#EDE8FF] dark:border-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-center"
                    >
                      <Share2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </ToolShell>
  );
};
