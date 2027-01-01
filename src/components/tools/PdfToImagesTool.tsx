import React, {useEffect, useRef, useState} from 'react';
import {Archive, Download, FileText, RotateCcw, Share2} from 'lucide-react';
import JSZip from 'jszip';
import {useApp} from '../../context/AppContext';
import {
  canvasToBlob,
  downloadBlob,
  formatBytes,
  parsePageRangeGroups,
  shareOrDownloadBlob,
  stripExtension,
  validatePdfFile,
} from '../../lib/fileUtils';
import {loadPdfDocument, PdfLoadError, renderPdfPageToCanvas} from '../../lib/pdfjs';
import {FileDropzone} from '../common/FileDropzone';
import {ProgressOverlay} from '../common/ProgressOverlay';
import {ToolShell} from '../common/ToolShell';

interface RenderedPageImage {
  pageNumber: number;
  blob: Blob;
  url: string;
  fileName: string;
}

export const PdfToImagesTool: React.FC = () => {
  const {t, addRecentFile} = useApp();
  const [file, setFile] = useState<File | null>(null);
  const [pageCount, setPageCount] = useState(0);
  const [format, setFormat] = useState<'image/jpeg' | 'image/png'>('image/jpeg');
  const [scale, setScale] = useState<1 | 2 | 3>(2);
  const [rangeText, setRangeText] = useState('');
  const [images, setImages] = useState<RenderedPageImage[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [progress, setProgress] = useState({active: false, value: 0, message: ''});
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      images.forEach((img) => URL.revokeObjectURL(img.url));
    };
  }, [images]);

  const handleSelectFile = async (files: File[]) => {
    const selected = files[0];
    if (!selected) return;
    setError(null);
    setWarning(null);
    images.forEach((img) => URL.revokeObjectURL(img.url));
    setImages([]);

    const check = await validatePdfFile(selected);
    if (!check.valid) {
      setError(t[check.errorKey as keyof typeof t] as string);
      return;
    }
    if (check.warningKey) setWarning(t[check.warningKey as keyof typeof t] as string);

    try {
      const buf = await selected.arrayBuffer();
      const doc = await loadPdfDocument(buf);
      setPageCount(doc.numPages);
      setFile(selected);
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

  const handleConvert = async () => {
    if (!file) return;
    setError(null);
    let targetPages: number[] = [];

    if (rangeText.trim()) {
      const parsed = parsePageRangeGroups(rangeText, pageCount);
      if (parsed.error || parsed.groups.length === 0) {
        setError(t.split.invalidRange);
        return;
      }
      targetPages = Array.from(new Set(parsed.groups.flat())).sort((a, b) => a - b);
    } else {
      for (let i = 1; i <= pageCount; i++) targetPages.push(i);
    }

    const controller = new AbortController();
    abortRef.current = controller;
    setProgress({active: true, value: 5, message: t.processing});

    try {
      const buf = await file.arrayBuffer();
      const doc = await loadPdfDocument(buf);
      const base = stripExtension(file.name);
      const ext = format === 'image/png' ? 'png' : 'jpg';
      const out: RenderedPageImage[] = [];

      for (let idx = 0; idx < targetPages.length; idx++) {
        if (controller.signal.aborted) {
          await doc.destroy();
          throw new Error('CANCELLED');
        }
        const pNum = targetPages[idx];
        setProgress({
          active: true,
          value: Math.round(((idx + 0.5) / targetPages.length) * 95),
          message: `${t.page} ${pNum}/${pageCount}`,
        });

        const {canvas} = await renderPdfPageToCanvas(doc, pNum, scale);
        const blob = await canvasToBlob(canvas, format, 0.92);
        const fileName = `${base}_page_${pNum}.${ext}`;
        out.push({
          pageNumber: pNum,
          blob,
          url: URL.createObjectURL(blob),
          fileName,
        });
      }

      await doc.destroy();
      setImages(out);

      if (out.length === 1) {
        await addRecentFile({
          name: out[0].fileName,
          toolId: 'pdf-to-images',
          mimeType: format,
          size: out[0].blob.size,
          pageCount: 1,
          blob: out[0].blob,
        });
      }
    } catch (err: unknown) {
      if ((err as Error)?.message === 'CANCELLED') setError(t.errCancelled);
      else setError(t.errGeneric);
    } finally {
      setProgress({active: false, value: 0, message: ''});
      abortRef.current = null;
    }
  };

  const handleDownloadZip = async () => {
    if (images.length === 0 || !file) return;
    setError(null);
    setProgress({active: true, value: 30, message: t.processing});
    try {
      const zip = new JSZip();
      images.forEach((img) => zip.file(img.fileName, img.blob));
      const zipBlob = await zip.generateAsync({type: 'blob'});
      const zipName = `${stripExtension(file.name)}_images.zip`;
      downloadBlob(zipBlob, zipName);
      await addRecentFile({
        name: zipName,
        toolId: 'pdf-to-images',
        mimeType: 'application/zip',
        size: zipBlob.size,
        pageCount: images.length,
        blob: zipBlob,
      });
    } catch {
      setError(t.errGeneric);
    } finally {
      setProgress({active: false, value: 0, message: ''});
    }
  };

  const resetAll = () => {
    images.forEach((img) => URL.revokeObjectURL(img.url));
    setImages([]);
    setFile(null);
    setPageCount(0);
    setRangeText('');
    setError(null);
    setWarning(null);
  };

  return (
    <ToolShell toolId="pdf-to-images" error={error} warning={warning}>
      {!file ? (
        <FileDropzone accept="application/pdf,.pdf" label={t.selectPdf} onFilesSelected={handleSelectFile} />
      ) : (
        <>
          <div className="rounded-2xl border border-[#EDE8FF] dark:border-[#2C2552] bg-white dark:bg-[#1B1636] p-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-[#EFEAFF] dark:bg-[#28204F] text-[#5B3DF5] dark:text-[#A78BFA] flex items-center justify-center shrink-0">
                <FileText className="w-5 h-5" />
              </div>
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

          <div className="rounded-2xl border border-[#EDE8FF] dark:border-[#2C2552] bg-white dark:bg-[#1B1636] p-4 grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-2">
                {t.pdf2img.format}
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    {id: 'image/jpeg', label: 'JPG'},
                    {id: 'image/png', label: 'PNG'},
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setFormat(opt.id)}
                    className={`min-h-[40px] rounded-xl text-xs font-semibold border transition ${
                      format === opt.id
                        ? 'bg-[#5B3DF5] text-white border-[#5B3DF5] shadow-sm shadow-[#5B3DF5]/25'
                        : 'border-[#EDE8FF] dark:border-slate-700 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-2">
                {t.pdf2img.resolution}
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    {val: 1, label: '1x'},
                    {val: 2, label: '2x'},
                    {val: 3, label: '3x'},
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.val}
                    type="button"
                    onClick={() => setScale(opt.val)}
                    className={`min-h-[40px] rounded-xl text-xs font-semibold border transition ${
                      scale === opt.val
                        ? 'bg-[#5B3DF5] text-white border-[#5B3DF5] shadow-sm shadow-[#5B3DF5]/25'
                        : 'border-[#EDE8FF] dark:border-slate-700 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-2">
                {t.pdf2img.pageRangeOptional}
              </label>
              <input
                type="text"
                value={rangeText}
                onChange={(e) => setRangeText(e.target.value)}
                placeholder={t.pdf2img.allPagesPlaceholder}
                className="w-full min-h-[40px] px-3 rounded-xl border border-[#EDE8FF] dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-white"
              />
            </div>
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
                void handleConvert();
              }}
              className="min-h-[48px] px-6 rounded-xl bg-[#5B3DF5] text-white text-sm font-bold hover:bg-[#4F32E0] active:scale-[0.98] transition disabled:opacity-50 whitespace-nowrap"
            >
              {t.pdf2img.convertPages}
            </button>

            {images.length > 1 && (
              <button
                type="button"
                onClick={() => {
                  void handleDownloadZip();
                }}
                className="min-h-[48px] px-5 rounded-xl bg-[#5B3DF5] text-white shadow-sm shadow-[#5B3DF5]/25 text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap"
              >
                <Archive className="w-4 h-4" />
                <span>
                  {t.downloadAllZip} ({images.length})
                </span>
              </button>
            )}
          </div>

          {images.length > 0 && (
            <div className="space-y-3">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                {t.pdf2img.renderedImages} ({images.length})
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {images.map((img) => (
                  <div
                    key={img.pageNumber}
                    className="rounded-2xl border border-[#EDE8FF] dark:border-[#2C2552] bg-white dark:bg-[#1B1636] p-3 space-y-2.5"
                  >
                    <div className="aspect-[3/4] rounded-xl bg-slate-100 dark:bg-slate-950 overflow-hidden flex items-center justify-center">
                      <img src={img.url} alt={img.fileName} className="max-w-full max-h-full object-contain" />
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                          {t.page} {img.pageNumber}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                          {formatBytes(img.blob.size)}
                        </p>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => downloadBlob(img.blob, img.fileName)}
                          aria-label={t.download}
                          className="min-h-[40px] min-w-[40px] rounded-xl bg-[#5B3DF5] text-white hover:bg-[#4F32E0] flex items-center justify-center"
                        >
                          <Download className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            void shareOrDownloadBlob(img.blob, img.fileName);
                          }}
                          aria-label={t.share}
                          className="min-h-[40px] min-w-[40px] rounded-xl border border-[#EDE8FF] dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center justify-center"
                        >
                          <Share2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </ToolShell>
  );
};
