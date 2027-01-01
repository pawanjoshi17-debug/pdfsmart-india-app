import React, {useRef, useState} from 'react';
import {ArrowLeft, ArrowRight, CopyPlus, RotateCcw, RotateCw, Trash2} from 'lucide-react';
import {degrees, PDFDocument} from 'pdf-lib';
import {useApp} from '../../context/AppContext';
import {stripExtension, validatePdfFile} from '../../lib/fileUtils';
import {loadPdfDocument, PdfLoadError, renderPdfPageToDataUrl} from '../../lib/pdfjs';
import {FileDropzone} from '../common/FileDropzone';
import {ProgressOverlay} from '../common/ProgressOverlay';
import {ResultCard} from '../common/ResultCard';
import {ToolShell} from '../common/ToolShell';

interface PageEntry {
  uid: string;
  originalIndex: number; // 0-based
  thumb: string;
  rotationDelta: number; // 0, 90, 180, 270
}

export const OrganizePdfTool: React.FC = () => {
  const {t, language, addRecentFile} = useApp();
  const [file, setFile] = useState<File | null>(null);
  const [pages, setPages] = useState<PageEntry[]>([]);
  const [initialPages, setInitialPages] = useState<PageEntry[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [progress, setProgress] = useState({active: false, value: 0, message: ''});
  const [result, setResult] = useState<{blob: Blob; fileName: string; pageCount: number} | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const handleSelectFile = async (files: File[]) => {
    const selected = files[0];
    if (!selected) return;
    setError(null);
    setWarning(null);
    setResult(null);

    const check = await validatePdfFile(selected);
    if (!check.valid) {
      setError(t[check.errorKey as keyof typeof t] as string);
      return;
    }
    if (check.warningKey) setWarning(t[check.warningKey as keyof typeof t] as string);

    const controller = new AbortController();
    abortRef.current = controller;
    setProgress({active: true, value: 10, message: t.processing});

    try {
      const bytes = await selected.arrayBuffer();
      const doc = await loadPdfDocument(bytes);
      const maxThumbPages = 60;
      if (doc.numPages > maxThumbPages) {
        setWarning(
          language === 'hi'
            ? `मेमोरी सुरक्षा के लिए पहले ${maxThumbPages} पेजों के थंबनेल दिखाए जा रहे हैं, लेकिन सभी ${doc.numPages} पेज सेव होंगे।`
            : `Showing thumbnails for the first ${maxThumbPages} pages to protect mobile memory; all ${doc.numPages} pages will still be exported.`,
        );
      }
      const loaded: PageEntry[] = [];
      for (let i = 1; i <= doc.numPages; i++) {
        if (controller.signal.aborted) {
          await doc.destroy();
          throw new Error('CANCELLED');
        }
        setProgress({
          active: true,
          value: Math.round((i / doc.numPages) * 95),
          message: `${t.page} ${i}/${doc.numPages}`,
        });
        const thumb = i <= maxThumbPages ? await renderPdfPageToDataUrl(doc, i, 0.35) : '';
        loaded.push({
          uid: `p_${i}_${Math.random().toString(36).slice(2, 6)}`,
          originalIndex: i - 1,
          thumb,
          rotationDelta: 0,
        });
      }
      await doc.destroy();
      setFile(selected);
      setPages(loaded);
      setInitialPages(loaded);
    } catch (err) {
      if ((err as Error)?.message === 'CANCELLED') {
        setError(t.errCancelled);
      } else if (err instanceof PdfLoadError) {
        if (err.kind === 'password_required') setError(t.errEncryptedPdf);
        else setError(t.errCorruptedPdf);
      } else {
        setError(t.errGeneric);
      }
    } finally {
      setProgress({active: false, value: 0, message: ''});
      abortRef.current = null;
    }
  };

  const move = (idx: number, delta: -1 | 1) => {
    const target = idx + delta;
    if (target < 0 || target >= pages.length) return;
    setPages((prev) => {
      const next = [...prev];
      [next[idx], next[target]] = [next[target], next[idx]];
      return next;
    });
  };

  const rotatePage = (uid: string) => {
    setPages((prev) =>
      prev.map((p) => (p.uid === uid ? {...p, rotationDelta: (p.rotationDelta + 90) % 360} : p)),
    );
  };

  const duplicatePage = (idx: number) => {
    setPages((prev) => {
      const item = prev[idx];
      const copy: PageEntry = {
        ...item,
        uid: `dup_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      };
      const next = [...prev];
      next.splice(idx + 1, 0, copy);
      return next;
    });
  };

  const deletePage = (uid: string) => {
    if (pages.length <= 1) {
      setError(t.organize.keepOnePage);
      return;
    }
    setError(null);
    setPages((prev) => prev.filter((p) => p.uid !== uid));
  };

  const handleExport = async () => {
    if (!file || pages.length === 0) return;
    setError(null);
    const controller = new AbortController();
    abortRef.current = controller;
    setProgress({active: true, value: 15, message: t.processing});

    try {
      const srcBytes = await file.arrayBuffer();
      const srcDoc = await PDFDocument.load(srcBytes);
      const outDoc = await PDFDocument.create();

      for (let i = 0; i < pages.length; i++) {
        if (controller.signal.aborted) throw new Error('CANCELLED');
        const entry = pages[i];
        setProgress({
          active: true,
          value: Math.round(((i + 0.5) / pages.length) * 80) + 10,
          message: `${t.page} ${i + 1}/${pages.length}`,
        });
        const [copied] = await outDoc.copyPages(srcDoc, [entry.originalIndex]);
        if (entry.rotationDelta !== 0) {
          const currentRot = copied.getRotation().angle;
          copied.setRotation(degrees((currentRot + entry.rotationDelta) % 360));
        }
        outDoc.addPage(copied);
      }

      if (controller.signal.aborted) throw new Error('CANCELLED');
      setProgress({active: true, value: 94, message: t.processing});
      const outBytes = await outDoc.save();
      const blob = new Blob([new Uint8Array(outBytes)], {type: 'application/pdf'});
      const fileName = `${stripExtension(file.name)}_organized.pdf`;

      await addRecentFile({
        name: fileName,
        toolId: 'organize-pdf',
        mimeType: 'application/pdf',
        size: blob.size,
        pageCount: pages.length,
        blob,
      });

      setResult({blob, fileName, pageCount: pages.length});
    } catch (err: unknown) {
      if ((err as Error)?.message === 'CANCELLED') setError(t.errCancelled);
      else if ((err as Error)?.message?.toLowerCase().includes('encrypted')) setError(t.errEncryptedPdf);
      else setError(t.errGeneric);
    } finally {
      setProgress({active: false, value: 0, message: ''});
      abortRef.current = null;
    }
  };

  const resetAll = () => {
    setFile(null);
    setPages([]);
    setInitialPages([]);
    setResult(null);
    setError(null);
    setWarning(null);
  };

  return (
    <ToolShell toolId="organize-pdf" error={error} warning={warning}>
      {result ? (
        <ResultCard fileName={result.fileName} blob={result.blob} pageCount={result.pageCount} onReset={resetAll} />
      ) : (
        <>
          {!file ? (
            <>
              <FileDropzone
                accept="application/pdf,.pdf"
                label={t.selectPdf}
                onFilesSelected={(f) => {
                  void handleSelectFile(f);
                }}
              />
              <ProgressOverlay
                active={progress.active}
                progress={progress.value}
                message={progress.message}
                onCancel={() => abortRef.current?.abort()}
              />
            </>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  {t.organize.instructions} ({pages.length} {t.pages})
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPages(initialPages)}
                    className="min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>{t.organize.restoreAll}</span>
                  </button>
                  <button
                    type="button"
                    onClick={resetAll}
                    className="min-h-[40px] px-3 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    {t.reset}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                {pages.map((p, idx) => (
                  <div
                    key={p.uid}
                    className="rounded-2xl border border-[#EDE8FF] dark:border-[#2C2552] bg-white dark:bg-[#1B1636] p-2.5 flex flex-col gap-2"
                  >
                    <div className="relative aspect-[3/4] rounded-xl bg-slate-100 dark:bg-slate-950 overflow-hidden flex items-center justify-center p-2">
                      {p.thumb ? (
                        <img
                          src={p.thumb}
                          alt={`${t.page} ${idx + 1}`}
                          className="max-w-full max-h-full object-contain transition-transform"
                          style={{transform: `rotate(${p.rotationDelta}deg)`}}
                        />
                      ) : (
                        <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                          {t.page} {p.originalIndex + 1}
                        </span>
                      )}
                      <span className="absolute top-1.5 left-1.5 px-2 py-0.5 rounded-md bg-slate-900/80 text-white text-[11px] font-bold tabular-nums">
                        {idx + 1}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-0.5 pt-1 border-t border-slate-100 dark:border-[#2C2552]">
                      <button
                        type="button"
                        onClick={() => move(idx, -1)}
                        disabled={idx === 0}
                        aria-label={t.moveUp}
                        className="min-h-[38px] min-w-[32px] rounded-lg flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30"
                      >
                        <ArrowLeft className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => move(idx, 1)}
                        disabled={idx === pages.length - 1}
                        aria-label={t.moveDown}
                        className="min-h-[38px] min-w-[32px] rounded-lg flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30"
                      >
                        <ArrowRight className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => rotatePage(p.uid)}
                        aria-label={t.rotateRight}
                        className="min-h-[38px] min-w-[32px] rounded-lg flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        <RotateCw className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => duplicatePage(idx)}
                        aria-label={t.organize.duplicate}
                        className="min-h-[38px] min-w-[32px] rounded-lg flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        <CopyPlus className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => deletePage(p.uid)}
                        aria-label={t.delete}
                        className="min-h-[38px] min-w-[32px] rounded-lg flex items-center justify-center text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <ProgressOverlay
                active={progress.active}
                progress={progress.value}
                message={progress.message}
                onCancel={() => abortRef.current?.abort()}
              />

              <button
                type="button"
                disabled={progress.active}
                onClick={() => {
                  void handleExport();
                }}
                className="min-h-[48px] px-6 rounded-xl bg-[#5B3DF5] text-white text-sm font-bold hover:bg-[#4F32E0] active:scale-[0.98] transition"
              >
                {t.organize.savePdf} ({pages.length} {t.pages})
              </button>
            </>
          )}
        </>
      )}
    </ToolShell>
  );
};
