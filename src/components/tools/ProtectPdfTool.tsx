import React, {useRef, useState} from 'react';
import {Eye, EyeOff, FileText, Lock, RotateCcw} from 'lucide-react';
import {jsPDF} from 'jspdf';
import {useApp} from '../../context/AppContext';
import {formatBytes, stripExtension, validatePdfFile} from '../../lib/fileUtils';
import {loadPdfDocument, PdfLoadError, renderPdfPageToCanvas} from '../../lib/pdfjs';
import {FileDropzone} from '../common/FileDropzone';
import {ProgressOverlay} from '../common/ProgressOverlay';
import {ResultCard} from '../common/ResultCard';
import {ToolShell} from '../common/ToolShell';

export const ProtectPdfTool: React.FC = () => {
  const {t, language, addRecentFile} = useApp();
  const [file, setFile] = useState<File | null>(null);
  const [pageCount, setPageCount] = useState(0);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [allowPrint, setAllowPrint] = useState(true);
  const [allowCopy, setAllowCopy] = useState(false);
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

    try {
      const doc = await loadPdfDocument(await selected.arrayBuffer());
      setPageCount(doc.numPages);
      setFile(selected);
      await doc.destroy();
    } catch (err) {
      if (err instanceof PdfLoadError && err.kind === 'password_required') setError(t.errEncryptedPdf);
      else setError(t.errCorruptedPdf);
    }
  };

  const getStrength = () => {
    if (password.length < 4) return null;
    const score =
      (password.length >= 8 ? 1 : 0) +
      (/[A-Z]/.test(password) && /[a-z]/.test(password) ? 1 : 0) +
      (/\d/.test(password) ? 1 : 0) +
      (/[^A-Za-z0-9]/.test(password) ? 1 : 0);
    if (score >= 3) return {label: t.protect.strengthStrong, color: 'text-emerald-700 dark:text-emerald-400'};
    if (score >= 2) return {label: t.protect.strengthMedium, color: 'text-amber-700 dark:text-amber-400'};
    return {label: t.protect.strengthWeak, color: 'text-red-600 dark:text-red-400'};
  };

  const generateOwnerSecret = () => {
    if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
      const bytes = new Uint8Array(16);
      crypto.getRandomValues(bytes);
      return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    }
    return `${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;
  };

  const handleProtect = async () => {
    if (!file) return;
    setError(null);

    if (password.length < 4) {
      setError(t.protect.passwordTooShort);
      return;
    }
    if (password !== confirmPassword) {
      setError(t.protect.passwordMismatch);
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;
    setProgress({active: true, value: 8, message: t.processing});

    try {
      const pdfDoc = await loadPdfDocument(await file.arrayBuffer());
      const firstPage = await pdfDoc.getPage(1);
      const firstVp = firstPage.getViewport({scale: 1});
      firstPage.cleanup();

      const perms: ('print' | 'modify' | 'copy' | 'annot-forms')[] = [];
      if (allowPrint) perms.push('print');
      if (allowCopy) perms.push('copy');

      const out = new jsPDF({
        orientation: firstVp.width > firstVp.height ? 'l' : 'p',
        unit: 'pt',
        format: [firstVp.width, firstVp.height],
        compress: true,
        encryption: {
          userPassword: password,
          ownerPassword: generateOwnerSecret(),
          userPermissions: perms,
        },
      });

      for (let p = 1; p <= pdfDoc.numPages; p++) {
        if (controller.signal.aborted) {
          await pdfDoc.destroy();
          throw new Error('CANCELLED');
        }
        setProgress({
          active: true,
          value: Math.round(((p - 0.3) / pdfDoc.numPages) * 88),
          message: `${t.page} ${p}/${pdfDoc.numPages}`,
        });

        const pg = await pdfDoc.getPage(p);
        const vp1 = pg.getViewport({scale: 1});
        pg.cleanup();

        const {canvas} = await renderPdfPageToCanvas(pdfDoc, p, 2.0);
        const imgData = canvas.toDataURL('image/jpeg', 0.9);

        if (p > 1) {
          out.addPage([vp1.width, vp1.height], vp1.width > vp1.height ? 'l' : 'p');
        }
        out.addImage(imgData, 'JPEG', 0, 0, vp1.width, vp1.height, undefined, 'FAST');
      }

      await pdfDoc.destroy();
      if (controller.signal.aborted) throw new Error('CANCELLED');

      setProgress({active: true, value: 96, message: t.processing});
      const blob = out.output('blob');
      const fileName = `${stripExtension(file.name)}_protected.pdf`;

      await addRecentFile({
        name: fileName,
        toolId: 'protect-pdf',
        mimeType: 'application/pdf',
        size: blob.size,
        pageCount,
        blob,
      });

      setResult({blob, fileName, pageCount});
    } catch (err: unknown) {
      if ((err as Error)?.message === 'CANCELLED') setError(t.errCancelled);
      else setError(t.errGeneric);
    } finally {
      setProgress({active: false, value: 0, message: ''});
      abortRef.current = null;
    }
  };

  const strength = getStrength();

  const resetAll = () => {
    setFile(null);
    setPageCount(0);
    setPassword('');
    setConfirmPassword('');
    setResult(null);
    setError(null);
  };

  return (
    <ToolShell toolId="protect-pdf" error={error} warning={warning}>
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
              <FileText className="w-5 h-5 text-[#5B3DF5] dark:text-[#A78BFA] shrink-0" />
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

          <div className="rounded-2xl border border-[#EDE8FF] dark:border-[#2C2552] bg-white dark:bg-[#1B1636] p-5 space-y-4">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  {t.protect.userPassword}
                </label>
                {strength && <span className={`text-xs font-bold ${strength.color}`}>{strength.label}</span>}
              </div>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={t.protect.passwordPlaceholder}
                  autoComplete="new-password"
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

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                {t.protect.confirmPassword}
              </label>
              <input
                type={showPassword ? 'text' : 'password'}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder={t.protect.confirmPassword}
                autoComplete="new-password"
                className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
              />
            </div>

            <div className="flex flex-wrap gap-4 pt-1">
              <label className="inline-flex items-center gap-2 min-h-[40px] text-sm text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={allowPrint}
                  onChange={(e) => setAllowPrint(e.target.checked)}
                  className="w-4 h-4 accent-[#5B3DF5] rounded"
                />
                <span>{t.protect.allowPrint}</span>
              </label>
              <label className="inline-flex items-center gap-2 min-h-[40px] text-sm text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={allowCopy}
                  onChange={(e) => setAllowCopy(e.target.checked)}
                  className="w-4 h-4 accent-[#5B3DF5] rounded"
                />
                <span>{t.protect.allowCopy}</span>
              </label>
            </div>

            <p className="text-xs text-slate-500 dark:text-slate-400">{t.protect.localEncryptNote}</p>
            <p className="text-xs text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/60 rounded-xl px-3.5 py-2.5">
              {language === 'hi'
                ? 'नोट: ब्राउज़र-आधारित एन्क्रिप्शन सभी पेजों को उच्च-गुणवत्ता वाली इमेज में बदलकर लॉक करता है (मूल selectable text/links محفوظ नहीं रहते)।'
                : 'Note: Client-side encryption locks pages as high-resolution images inside the PDF, so original selectable text and hyperlinks are not preserved.'}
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
            disabled={progress.active}
            onClick={() => {
              void handleProtect();
            }}
            className="min-h-[48px] px-6 rounded-xl bg-[#5B3DF5] text-white text-sm font-bold hover:bg-[#4F32E0] inline-flex items-center gap-2 disabled:opacity-50"
          >
            <Lock className="w-4 h-4" />
            <span>{t.protect.protectNow}</span>
          </button>
        </>
      )}
    </ToolShell>
  );
};
