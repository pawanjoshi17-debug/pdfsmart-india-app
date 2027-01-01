import React, {useRef, useState} from 'react';
import {AlertCircle, Download, FileText, RotateCcw} from 'lucide-react';
import {PDFDocument} from 'pdf-lib';
import {useApp} from '../../context/AppContext';
import {canvasToBlob, downloadBlob, formatBytes, stripExtension, validatePdfFile} from '../../lib/fileUtils';
import {loadPdfDocument, PdfLoadError, renderPdfPageToCanvas} from '../../lib/pdfjs';
import {FileDropzone} from '../common/FileDropzone';
import {ProgressOverlay} from '../common/ProgressOverlay';
import {ResultCard} from '../common/ResultCard';
import {ToolShell} from '../common/ToolShell';

type CompressionPreset = 'lossless' | 'balanced' | 'maximum';

interface CompressionResult {
  reduced: boolean;
  blob: Blob;
  fileName: string;
  originalSize: number;
  outputSize: number;
  pageCount: number;
}

export const CompressPdfTool: React.FC = () => {
  const {t, language, addRecentFile} = useApp();
  const [file, setFile] = useState<File | null>(null);
  const [pageCount, setPageCount] = useState(0);
  const [preset, setPreset] = useState<CompressionPreset>('balanced');
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [progress, setProgress] = useState({active: false, value: 0, message: ''});
  const [result, setResult] = useState<CompressionResult | null>(null);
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
      const bytes = await selected.arrayBuffer();
      const doc = await loadPdfDocument(bytes);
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

  const handleCompress = async () => {
    if (!file) return;
    setError(null);
    setResult(null);
    const controller = new AbortController();
    abortRef.current = controller;
    setProgress({active: true, value: 5, message: t.processing});

    try {
      const originalBytes = await file.arrayBuffer();
      const originalSize = file.size;
      let candidateBytes: Uint8Array;

      if (preset === 'lossless') {
        setProgress({active: true, value: 40, message: t.processing});
        const srcDoc = await PDFDocument.load(originalBytes);
        const cleanDoc = await PDFDocument.create();
        const copied = await cleanDoc.copyPages(srcDoc, srcDoc.getPageIndices());
        copied.forEach((p) => cleanDoc.addPage(p));
        candidateBytes = await cleanDoc.save({useObjectStreams: true, addDefaultPage: false});
      } else {
        const renderScale = preset === 'balanced' ? 1.5 : 1.1;
        const jpegQuality = preset === 'balanced' ? 0.68 : 0.45;
        const pdfJsDoc = await loadPdfDocument(originalBytes);
        const outDoc = await PDFDocument.create();

        for (let p = 1; p <= pdfJsDoc.numPages; p++) {
          if (controller.signal.aborted) {
            await pdfJsDoc.destroy();
            throw new Error('CANCELLED');
          }
          setProgress({
            active: true,
            value: Math.round(((p - 0.3) / pdfJsDoc.numPages) * 88),
            message: `${t.page} ${p}/${pdfJsDoc.numPages}`,
          });

          const pageProxy = await pdfJsDoc.getPage(p);
          const origVp = pageProxy.getViewport({scale: 1});
          pageProxy.cleanup();

          const {canvas} = await renderPdfPageToCanvas(pdfJsDoc, p, renderScale);
          const jpgBlob = await canvasToBlob(canvas, 'image/jpeg', jpegQuality);
          const jpgBytes = new Uint8Array(await jpgBlob.arrayBuffer());
          const embedded = await outDoc.embedJpg(jpgBytes);

          const outPage = outDoc.addPage([origVp.width, origVp.height]);
          outPage.drawImage(embedded, {
            x: 0,
            y: 0,
            width: origVp.width,
            height: origVp.height,
          });
        }

        await pdfJsDoc.destroy();
        if (controller.signal.aborted) throw new Error('CANCELLED');
        setProgress({active: true, value: 94, message: t.processing});
        candidateBytes = await outDoc.save({useObjectStreams: true});
      }

      const outBlob = new Blob([new Uint8Array(candidateBytes)], {type: 'application/pdf'});
      const reduced = outBlob.size < originalSize;
      const fileName = `${stripExtension(file.name)}_compressed.pdf`;

      if (reduced) {
        await addRecentFile({
          name: fileName,
          toolId: 'compress-pdf',
          mimeType: 'application/pdf',
          size: outBlob.size,
          originalSize,
          pageCount,
          blob: outBlob,
        });
      }

      setResult({
        reduced,
        blob: outBlob,
        fileName,
        originalSize,
        outputSize: outBlob.size,
        pageCount,
      });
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
    setPageCount(0);
    setResult(null);
    setError(null);
    setWarning(null);
  };

  return (
    <ToolShell toolId="compress-pdf" error={error} warning={warning}>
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
                  {t.originalSize}: {formatBytes(file.size)} · {pageCount} {t.pages}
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

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {(
              [
                {
                  id: 'lossless',
                  title: t.compress.presetLossless,
                  desc: t.compress.presetLosslessDesc,
                },
                {
                  id: 'balanced',
                  title: t.compress.presetBalanced,
                  desc: t.compress.presetBalancedDesc,
                },
                {
                  id: 'maximum',
                  title: t.compress.presetMaximum,
                  desc: t.compress.presetMaximumDesc,
                },
              ] as {id: CompressionPreset; title: string; desc: string}[]
            ).map((opt) => {
              const active = preset === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setPreset(opt.id);
                    setResult(null);
                  }}
                  className={`text-left rounded-2xl border p-4 transition ${
                    active
                      ? 'border-[#5B3DF5] bg-[#EFEAFF]/70 dark:bg-[#28204F]/70'
                      : 'border-[#EDE8FF] dark:border-[#2C2552] bg-white dark:bg-[#1B1636] hover:border-[#C4B5FD] dark:hover:border-[#43377A]'
                  }`}
                >
                  <p className="text-sm font-bold text-slate-900 dark:text-white">{opt.title}</p>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{opt.desc}</p>
                </button>
              );
            })}
          </div>

          {preset !== 'lossless' && (
            <p className="text-xs text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/60 rounded-xl px-3.5 py-2.5">
              {language === 'hi'
                ? 'नोट: Balanced और Maximum मोड पेजों को compressed images के रूप में सेव करते हैं (selectable text कम/हट सकता है)। टेक्स्ट और लिंक सुरक्षित रखने के लिए Lossless चुनें।'
                : 'Note: Balanced and Maximum presets convert pages to compressed images (selectable text and links will not be preserved). Use Lossless to keep text and vector quality.'}
            </p>
          )}

          <ProgressOverlay
            active={progress.active}
            progress={progress.value}
            message={progress.message}
            onCancel={() => abortRef.current?.abort()}
          />

          {!result && (
            <button
              type="button"
              disabled={progress.active}
              onClick={() => {
                void handleCompress();
              }}
              className="min-h-[48px] px-6 rounded-xl bg-[#5B3DF5] text-white text-sm font-bold hover:bg-[#4F32E0] active:scale-[0.98] transition disabled:opacity-50"
            >
              {t.compress.compressNow}
            </button>
          )}

          {result && result.reduced && (
            <ResultCard
              fileName={result.fileName}
              blob={result.blob}
              originalSize={result.originalSize}
              pageCount={result.pageCount}
              onReset={resetAll}
            />
          )}

          {result && !result.reduced && (
            <div className="rounded-2xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-5 space-y-3">
              <div className="flex items-start gap-3">
                <AlertCircle className="w-5 h-5 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
                <div>
                  <h3 className="text-sm font-bold text-amber-950 dark:text-amber-200">{t.compress.noReductionTitle}</h3>
                  <p className="mt-1 text-xs text-amber-900 dark:text-amber-300 leading-relaxed">
                    {t.compress.noReductionDesc}
                  </p>
                  <p className="mt-2 text-xs font-mono text-amber-900 dark:text-amber-200 tabular-nums">
                    {t.originalSize}: {formatBytes(result.originalSize)} · {t.outputSize}:{' '}
                    {formatBytes(result.outputSize)} ({t.noReduction})
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => downloadBlob(file, file.name)}
                  className="min-h-[44px] px-4 rounded-xl bg-[#5B3DF5] text-white shadow-sm shadow-[#5B3DF5]/25 text-xs font-semibold inline-flex items-center gap-2"
                >
                  <Download className="w-4 h-4" />
                  <span>{t.compress.downloadOriginal}</span>
                </button>
                {preset !== 'maximum' && (
                  <button
                    type="button"
                    onClick={() => {
                      setPreset('maximum');
                      setResult(null);
                    }}
                    className="min-h-[44px] px-4 rounded-xl border border-amber-400 dark:border-amber-700 text-amber-950 dark:text-amber-200 text-xs font-semibold"
                  >
                    {t.compress.presetMaximum}
                  </button>
                )}
              </div>
            </div>
          )}
        </>
      )}
    </ToolShell>
  );
};
