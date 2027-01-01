import React, {useEffect, useRef, useState} from 'react';
import {Check, Copy, Download, FileText, RotateCcw} from 'lucide-react';
import {createWorker, Worker} from 'tesseract.js';
import {useApp} from '../../context/AppContext';
import {
  downloadBlob,
  formatBytes,
  parsePageRangeGroups,
  stripExtension,
  validateImageFile,
  validatePdfFile,
} from '../../lib/fileUtils';
import {loadPdfDocument, PdfLoadError, renderPdfPageToCanvas} from '../../lib/pdfjs';
import {FileDropzone} from '../common/FileDropzone';
import {ProgressOverlay} from '../common/ProgressOverlay';
import {ToolShell} from '../common/ToolShell';

type OcrLang = 'eng' | 'hin' | 'eng+hin';

export const OcrTool: React.FC = () => {
  const {t, addRecentFile} = useApp();
  const [file, setFile] = useState<File | null>(null);
  const [isPdf, setIsPdf] = useState(false);
  const [pageCount, setPageCount] = useState(1);
  const [pageRange, setPageRange] = useState('');
  const [ocrLang, setOcrLang] = useState<OcrLang>('eng+hin');
  const [extractedText, setExtractedText] = useState('');
  const [hasRun, setHasRun] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [progress, setProgress] = useState({active: false, value: 0, message: ''});

  const workerRef = useRef<Worker | null>(null);
  const cancelledRef = useRef(false);

  useEffect(() => {
    return () => {
      cancelledRef.current = true;
      if (workerRef.current) {
        void workerRef.current.terminate().catch(() => {});
        workerRef.current = null;
      }
    };
  }, []);

  const handleSelectFile = async (files: File[]) => {
    const selected = files[0];
    if (!selected) return;
    setError(null);
    setWarning(null);
    setExtractedText('');
    setHasRun(false);

    const looksPdf = selected.type === 'application/pdf' || selected.name.toLowerCase().endsWith('.pdf');
    if (looksPdf) {
      const check = await validatePdfFile(selected);
      if (!check.valid) {
        setError(t[check.errorKey as keyof typeof t] as string);
        return;
      }
      if (check.warningKey) setWarning(t[check.warningKey as keyof typeof t] as string);
      try {
        const doc = await loadPdfDocument(await selected.arrayBuffer());
        setPageCount(doc.numPages);
        setIsPdf(true);
        setFile(selected);
        setPageRange(doc.numPages > 3 ? '1-3' : '');
        await doc.destroy();
      } catch (err) {
        if (err instanceof PdfLoadError && err.kind === 'password_required') setError(t.errEncryptedPdf);
        else setError(t.errCorruptedPdf);
      }
    } else {
      const check = validateImageFile(selected);
      if (!check.valid) {
        setError(t[check.errorKey as keyof typeof t] as string);
        return;
      }
      if (check.warningKey) setWarning(t[check.warningKey as keyof typeof t] as string);
      setIsPdf(false);
      setPageCount(1);
      setFile(selected);
    }
  };

  const handleCancel = async () => {
    cancelledRef.current = true;
    if (workerRef.current) {
      try {
        await workerRef.current.terminate();
      } catch {
        // Ignore
      }
      workerRef.current = null;
    }
  };

  const runOcr = async () => {
    if (!file) return;
    setError(null);
    setExtractedText('');
    setHasRun(false);
    cancelledRef.current = false;

    let pagesToScan = [1];
    if (isPdf) {
      if (pageRange.trim()) {
        const parsed = parsePageRangeGroups(pageRange, pageCount);
        if (parsed.error || parsed.groups.length === 0) {
          setError(t.split.invalidRange);
          return;
        }
        pagesToScan = Array.from(new Set(parsed.groups.flat())).sort((a, b) => a - b);
      } else {
        pagesToScan = Array.from({length: pageCount}, (_, i) => i + 1);
      }
    }

    setProgress({active: true, value: 5, message: t.processing});

    try {
      const worker = await createWorker(ocrLang, 1, {
        logger: (m) => {
          if (cancelledRef.current) return;
          if (typeof m.progress === 'number') {
            setProgress((prev) => ({
              ...prev,
              message: `${m.status || t.processing}`,
              value: Math.max(prev.value, Math.round(10 + m.progress * 40)),
            }));
          }
        },
      });
      workerRef.current = worker;

      const sections: string[] = [];

      if (isPdf) {
        const pdfDoc = await loadPdfDocument(await file.arrayBuffer());
        for (let i = 0; i < pagesToScan.length; i++) {
          if (cancelledRef.current) {
            await pdfDoc.destroy();
            throw new Error('CANCELLED');
          }
          const pNum = pagesToScan[i];
          setProgress({
            active: true,
            value: Math.round(((i + 0.2) / pagesToScan.length) * 90),
            message: `OCR ${t.page} ${pNum}/${pageCount}`,
          });
          const {canvas} = await renderPdfPageToCanvas(pdfDoc, pNum, 2.0);
          const {data} = await worker.recognize(canvas);
          if (cancelledRef.current) {
            await pdfDoc.destroy();
            throw new Error('CANCELLED');
          }
          const pageText = (data.text || '').trim();
          sections.push(`--- ${t.page} ${pNum} ---\n${pageText}`);
        }
        await pdfDoc.destroy();
      } else {
        const url = URL.createObjectURL(file);
        try {
          setProgress({active: true, value: 45, message: t.processing});
          const {data} = await worker.recognize(url);
          if (cancelledRef.current) throw new Error('CANCELLED');
          sections.push((data.text || '').trim());
        } finally {
          URL.revokeObjectURL(url);
        }
      }

      await worker.terminate();
      workerRef.current = null;

      const combined = sections.join('\n\n').trim();
      setExtractedText(combined);
      setHasRun(true);

      if (combined) {
        const txtBlob = new Blob([combined], {type: 'text/plain;charset=utf-8'});
        await addRecentFile({
          name: `${stripExtension(file.name)}_ocr.txt`,
          toolId: 'ocr',
          mimeType: 'text/plain',
          size: txtBlob.size,
          pageCount: pagesToScan.length,
          blob: txtBlob,
        });
      }
    } catch (err: unknown) {
      if (cancelledRef.current || (err as Error)?.message === 'CANCELLED') {
        setError(t.errCancelled);
      } else {
        setError(t.errGeneric);
      }
    } finally {
      setProgress({active: false, value: 0, message: ''});
      workerRef.current = null;
    }
  };

  const handleCopy = async () => {
    if (!extractedText) return;
    try {
      await navigator.clipboard.writeText(extractedText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback ignored
    }
  };

  const handleDownloadTxt = () => {
    if (!extractedText || !file) return;
    const blob = new Blob([extractedText], {type: 'text/plain;charset=utf-8'});
    downloadBlob(blob, `${stripExtension(file.name)}_ocr.txt`);
  };

  return (
    <ToolShell toolId="ocr" error={error} warning={warning}>
      {!file ? (
        <>
          <FileDropzone
            accept="application/pdf,.pdf,image/jpeg,image/png,image/webp,image/bmp"
            allowCamera
            label={t.ocr.selectInput}
            onFilesSelected={(f) => {
              void handleSelectFile(f);
            }}
          />
          <p className="text-xs text-slate-500 dark:text-slate-400">{t.ocr.firstLoadNote}</p>
        </>
      ) : (
        <>
          <div className="rounded-2xl border border-[#EDE8FF] dark:border-[#2C2552] bg-white dark:bg-[#1B1636] p-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <FileText className="w-5 h-5 text-teal-600 dark:text-teal-400 shrink-0" />
              <div className="min-w-0">
                <p className="text-sm font-bold text-slate-900 dark:text-white truncate">{file.name}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  {formatBytes(file.size)}
                  {isPdf ? ` · ${pageCount} ${t.pages}` : ''}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setFile(null);
                setExtractedText('');
                setHasRun(false);
                setError(null);
              }}
              className="min-h-[40px] px-3 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{t.reset}</span>
            </button>
          </div>

          <div className="rounded-2xl border border-[#EDE8FF] dark:border-[#2C2552] bg-white dark:bg-[#1B1636] p-4 space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-2">
                {t.ocr.languageLabel}
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {(
                  [
                    {id: 'eng', label: t.ocr.langEng},
                    {id: 'hin', label: t.ocr.langHin},
                    {id: 'eng+hin', label: t.ocr.langBoth},
                  ] as {id: OcrLang; label: string}[]
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setOcrLang(opt.id)}
                    className={`min-h-[44px] px-3 rounded-xl text-xs font-semibold border transition ${
                      ocrLang === opt.id
                        ? 'bg-[#5B3DF5] text-white border-[#5B3DF5] shadow-sm shadow-[#5B3DF5]/25'
                        : 'border-[#EDE8FF] dark:border-slate-700 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {isPdf && (
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
                  {t.ocr.pageRangeLabel} (1–{pageCount})
                </label>
                <input
                  type="text"
                  value={pageRange}
                  onChange={(e) => setPageRange(e.target.value)}
                  placeholder={t.pdf2img.allPagesPlaceholder}
                  className="w-full sm:max-w-xs min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
                />
              </div>
            )}
          </div>

          <ProgressOverlay
            active={progress.active}
            progress={progress.value}
            message={progress.message}
            onCancel={() => {
              void handleCancel();
            }}
          />

          <button
            type="button"
            disabled={progress.active}
            onClick={() => {
              void runOcr();
            }}
            className="min-h-[48px] px-6 rounded-xl bg-[#5B3DF5] text-white text-sm font-bold hover:bg-[#4F32E0] active:scale-[0.98] transition disabled:opacity-50"
          >
            {t.ocr.startOcr}
          </button>

          {hasRun && (
            <div className="rounded-2xl border border-[#EDE8FF] dark:border-[#2C2552] bg-white dark:bg-[#1B1636] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">{t.ocr.extractedText}</h2>
                {extractedText && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        void handleCopy();
                      }}
                      className="min-h-[40px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 inline-flex items-center gap-1.5"
                    >
                      {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copied ? t.copied : t.copyText}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadTxt}
                      className="min-h-[40px] px-3.5 rounded-xl bg-[#5B3DF5] text-white shadow-sm shadow-[#5B3DF5]/25 text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>{t.ocr.downloadTxt}</span>
                    </button>
                  </div>
                )}
              </div>

              {extractedText ? (
                <textarea
                  value={extractedText}
                  onChange={(e) => setExtractedText(e.target.value)}
                  rows={10}
                  className="w-full rounded-xl border border-[#EDE8FF] dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3.5 text-sm text-slate-900 dark:text-slate-100 leading-relaxed focus:outline-none focus:ring-2 focus:ring-[#5B3DF5]/30"
                />
              ) : (
                <p className="text-sm text-slate-500 dark:text-slate-400 py-4">{t.ocr.emptyResult}</p>
              )}
            </div>
          )}
        </>
      )}
    </ToolShell>
  );
};
