import React, {useRef, useState} from 'react';
import {CheckCircle2, Eye, EyeOff, FileText, RotateCcw, Unlock} from 'lucide-react';
import {PDFDocument} from 'pdf-lib';
import {useApp} from '../../context/AppContext';
import {canvasToBlob, formatBytes, stripExtension, validatePdfFile} from '../../lib/fileUtils';
import {loadPdfDocument, PdfLoadError, renderPdfPageToCanvas} from '../../lib/pdfjs';
import {FileDropzone} from '../common/FileDropzone';
import {ProgressOverlay} from '../common/ProgressOverlay';
import {ResultCard} from '../common/ResultCard';
import {ToolShell} from '../common/ToolShell';

export const UnlockPdfTool: React.FC = () => {
  const {t, language, addRecentFile} = useApp();
  const [file, setFile] = useState<File | null>(null);
  const [needsPassword, setNeedsPassword] = useState(false);
  const [alreadyOpen, setAlreadyOpen] = useState(false);
  const [authorized, setAuthorized] = useState(false);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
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
    setNeedsPassword(false);
    setAlreadyOpen(false);
    setPassword('');

    const check = await validatePdfFile(selected);
    if (!check.valid) {
      setError(t[check.errorKey as keyof typeof t] as string);
      return;
    }
    if (check.warningKey) setWarning(t[check.warningKey as keyof typeof t] as string);

    try {
      const doc = await loadPdfDocument(await selected.arrayBuffer());
      await doc.destroy();
      setFile(selected);
      setAlreadyOpen(true);
    } catch (err) {
      if (err instanceof PdfLoadError && err.kind === 'password_required') {
        setFile(selected);
        setNeedsPassword(true);
      } else if (err instanceof PdfLoadError && err.kind === 'corrupted') {
        setError(t.errCorruptedPdf);
      } else {
        setError(t.errGeneric);
      }
    }
  };

  const handleUnlock = async () => {
    if (!file) return;
    setError(null);

    if (!authorized) {
      setError(t.unlock.authRequired);
      return;
    }
    if (needsPassword && !password) {
      setError(t.errWrongPassword);
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;
    setProgress({active: true, value: 10, message: t.processing});

    try {
      const srcBytes = await file.arrayBuffer();
      const pdfJsDoc = await loadPdfDocument(srcBytes, password);
      const outDoc = await PDFDocument.create();
      const total = pdfJsDoc.numPages;

      for (let p = 1; p <= total; p++) {
        if (controller.signal.aborted) {
          await pdfJsDoc.destroy();
          throw new Error('CANCELLED');
        }
        setProgress({
          active: true,
          value: Math.round(((p - 0.3) / total) * 88),
          message: `${t.page} ${p}/${total}`,
        });

        const pg = await pdfJsDoc.getPage(p);
        const vp1 = pg.getViewport({scale: 1});
        pg.cleanup();

        const {canvas} = await renderPdfPageToCanvas(pdfJsDoc, p, 2.0);
        const jpgBlob = await canvasToBlob(canvas, 'image/jpeg', 0.92);
        const jpgBytes = new Uint8Array(await jpgBlob.arrayBuffer());
        const embedded = await outDoc.embedJpg(jpgBytes);

        const outPage = outDoc.addPage([vp1.width, vp1.height]);
        outPage.drawImage(embedded, {x: 0, y: 0, width: vp1.width, height: vp1.height});
      }

      await pdfJsDoc.destroy();
      if (controller.signal.aborted) throw new Error('CANCELLED');

      setProgress({active: true, value: 96, message: t.processing});
      const outBytes = await outDoc.save();
      const blob = new Blob([new Uint8Array(outBytes)], {type: 'application/pdf'});
      const fileName = `${stripExtension(file.name)}_unlocked.pdf`;

      await addRecentFile({
        name: fileName,
        toolId: 'unlock-pdf',
        mimeType: 'application/pdf',
        size: blob.size,
        pageCount: total,
        blob,
      });

      setResult({blob, fileName, pageCount: total});
    } catch (err: unknown) {
      if ((err as Error)?.message === 'CANCELLED') {
        setError(t.errCancelled);
      } else if (err instanceof PdfLoadError && err.kind === 'incorrect_password') {
        setError(t.errWrongPassword);
      } else {
        setError(t.errGeneric);
      }
    } finally {
      setProgress({active: false, value: 0, message: ''});
      abortRef.current = null;
    }
  };

  const resetAll = () => {
    setFile(null);
    setNeedsPassword(false);
    setAlreadyOpen(false);
    setAuthorized(false);
    setPassword('');
    setResult(null);
    setError(null);
  };

  return (
    <ToolShell toolId="unlock-pdf" error={error} warning={warning}>
      {result ? (
        <ResultCard fileName={result.fileName} blob={result.blob} pageCount={result.pageCount} onReset={resetAll} />
      ) : !file ? (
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
              <FileText className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <div className="min-w-0">
                <p className="text-sm font-bold text-slate-900 dark:text-white truncate">{file.name}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">{formatBytes(file.size)}</p>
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

          {alreadyOpen ? (
            <div className="rounded-2xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/30 p-5 flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
              <p className="text-sm text-emerald-900 dark:text-emerald-200">{t.unlock.alreadyUnlocked}</p>
            </div>
          ) : (
            <>
              <div className="rounded-2xl border border-[#EDE8FF] dark:border-[#2C2552] bg-white dark:bg-[#1B1636] p-5 space-y-4">
                <p className="text-xs text-slate-600 dark:text-slate-400">{t.unlock.passwordRequiredNote}</p>

                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {t.unlock.passwordLabel}
                  </label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={t.unlock.passwordPlaceholder}
                      className="w-full min-h-[46px] pl-3.5 pr-12 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((s) => !s)}
                      aria-label={language === 'hi' ? 'पासवर्ड दिखाएँ/छुपाएँ' : 'Toggle password visibility'}
                      className="absolute right-1 top-1/2 -translate-y-1/2 min-h-[40px] min-w-[40px] flex items-center justify-center text-slate-500"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <label className="flex items-start gap-2.5 text-xs sm:text-sm text-slate-700 dark:text-slate-300 cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={authorized}
                    onChange={(e) => setAuthorized(e.target.checked)}
                    className="w-4 h-4 mt-0.5 accent-[#5B3DF5] rounded shrink-0"
                  />
                  <span>{t.unlock.authCheckbox}</span>
                </label>

                <p className="text-xs text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/60 rounded-xl px-3.5 py-2.5">
                  {language === 'hi'
                    ? 'नोट: ब्राउज़र में अनलॉक की गई प्रति पेजों को उच्च-गुणवत्ता वाली इमेज के रूप में सेव करती है (मूल selectable text/links सुरक्षित नहीं रहते)।'
                    : 'Note: The browser-unlocked copy exports pages as high-resolution images, so original selectable text and hyperlinks are not preserved.'}
                </p>
              </div>

              <ProgressOverlay
                active={progress.active}
                progress={progress.value}
                message={progress.message}
                onCancel={() => abortRef.current?.abort()}
              />

              <button
                type="button"
                disabled={progress.active || !authorized}
                onClick={() => {
                  void handleUnlock();
                }}
                className="min-h-[48px] px-6 rounded-xl bg-[#5B3DF5] text-white text-sm font-bold hover:bg-[#4F32E0] inline-flex items-center gap-2 disabled:opacity-50"
              >
                <Unlock className="w-4 h-4" />
                <span>{t.unlock.unlockNow}</span>
              </button>
            </>
          )}
        </>
      )}
    </ToolShell>
  );
};
