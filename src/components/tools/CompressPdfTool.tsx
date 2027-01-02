import React, {useEffect, useRef, useState} from 'react';
import {AlertCircle, CheckCircle2, Download, FileText, RotateCcw, Target} from 'lucide-react';
import {PDFDocument} from 'pdf-lib';
import {useApp} from '../../context/AppContext';
import {
  COMPRESSION_RUNGS,
  MAX_TARGET_KB,
  MIN_TARGET_KB,
  TARGET_KB_PRESETS,
  parseTargetKb,
  selectStartRungIndex,
} from '../../lib/compression';
import {canvasToBlob, downloadBlob, formatBytes, stripExtension, validatePdfFile} from '../../lib/fileUtils';
import {LoadedPdfDocument, loadPdfDocument, PdfLoadError, renderPdfPageToCanvas} from '../../lib/pdfjs';
import {FileDropzone} from '../common/FileDropzone';
import {ProgressOverlay} from '../common/ProgressOverlay';
import {ResultCard} from '../common/ResultCard';
import {ToolShell} from '../common/ToolShell';

type CompressionPreset = 'lossless' | 'balanced' | 'maximum' | 'target';

interface CompressionResult {
  reduced: boolean;
  blob: Blob;
  fileName: string;
  originalSize: number;
  outputSize: number;
  pageCount: number;
  targetBytes?: number;
  targetReached?: boolean;
}

interface RenderedPage {
  canvas: HTMLCanvasElement;
  width: number;
  height: number;
}

function releaseCanvases(pages: RenderedPage[]): void {
  for (const p of pages) {
    p.canvas.width = 0;
    p.canvas.height = 0;
  }
}

async function encodePdfFromCanvases(pages: RenderedPage[], quality: number): Promise<Uint8Array> {
  const outDoc = await PDFDocument.create();
  for (const p of pages) {
    const jpgBlob = await canvasToBlob(p.canvas, 'image/jpeg', quality);
    const jpgBytes = new Uint8Array(await jpgBlob.arrayBuffer());
    const embedded = await outDoc.embedJpg(jpgBytes);
    const outPage = outDoc.addPage([p.width, p.height]);
    outPage.drawImage(embedded, {
      x: 0,
      y: 0,
      width: p.width,
      height: p.height,
    });
  }
  return await outDoc.save({useObjectStreams: true});
}

async function renderAllPagesAtScale(
  pdfJsDoc: LoadedPdfDocument,
  scale: number,
  signal: AbortSignal,
  onPage?: (page: number, total: number) => void,
): Promise<RenderedPage[]> {
  const rendered: RenderedPage[] = [];
  for (let p = 1; p <= pdfJsDoc.numPages; p++) {
    if (signal.aborted) {
      releaseCanvases(rendered);
      throw new Error('CANCELLED');
    }
    onPage?.(p, pdfJsDoc.numPages);
    const pageProxy = await pdfJsDoc.getPage(p);
    const origVp = pageProxy.getViewport({scale: 1});
    pageProxy.cleanup();
    const {canvas} = await renderPdfPageToCanvas(pdfJsDoc, p, scale);
    rendered.push({canvas, width: origVp.width, height: origVp.height});
  }
  return rendered;
}

export const CompressPdfTool: React.FC = () => {
  const {t, language, addRecentFile} = useApp();
  const [file, setFile] = useState<File | null>(null);
  const [pageCount, setPageCount] = useState(0);
  const [preset, setPreset] = useState<CompressionPreset>('balanced');
  const [targetKbInput, setTargetKbInput] = useState('200');
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [progress, setProgress] = useState({active: false, value: 0, message: ''});
  const [result, setResult] = useState<CompressionResult | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const parsedTargetKb = parseTargetKb(targetKbInput);
  const alreadyUnderTarget =
    preset === 'target' && file !== null && parsedTargetKb !== null && file.size <= parsedTargetKb * 1024;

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
    if (preset === 'target' && parsedTargetKb === null) {
      setError(
        language === 'hi'
          ? `कृपया ${MIN_TARGET_KB} KB से ${MAX_TARGET_KB} KB के बीच सही साइज़ लिखें।`
          : `Please enter a valid target size between ${MIN_TARGET_KB} KB and ${MAX_TARGET_KB} KB.`,
      );
      return;
    }

    setError(null);
    setResult(null);
    const controller = new AbortController();
    abortRef.current = controller;
    setProgress({active: true, value: 5, message: t.processing});

    try {
      const originalBytes = await file.arrayBuffer();
      const originalSize = file.size;
      let candidateBytes: Uint8Array;
      let targetBytes: number | undefined;
      let targetReached: boolean | undefined;

      if (preset === 'lossless') {
        setProgress({active: true, value: 40, message: t.processing});
        const srcDoc = await PDFDocument.load(originalBytes);
        const cleanDoc = await PDFDocument.create();
        const copied = await cleanDoc.copyPages(srcDoc, srcDoc.getPageIndices());
        copied.forEach((p) => cleanDoc.addPage(p));
        candidateBytes = await cleanDoc.save({useObjectStreams: true, addDefaultPage: false});
      } else if (preset === 'target' && parsedTargetKb !== null) {
        targetBytes = parsedTargetKb * 1024;
        const pdfJsDoc = await loadPdfDocument(originalBytes);
        const startIdx = selectStartRungIndex(targetBytes, pdfJsDoc.numPages);
        const totalRungs = COMPRESSION_RUNGS.length - startIdx;
        let bestUnderTarget: Uint8Array | null = null;
        let smallestOverall: Uint8Array | null = null;

        try {
          for (let i = startIdx; i < COMPRESSION_RUNGS.length; i++) {
            if (controller.signal.aborted) throw new Error('CANCELLED');
            const rung = COMPRESSION_RUNGS[i];
            const stepNum = i - startIdx + 1;
            const baseProgress = Math.round(((stepNum - 1) / totalRungs) * 85) + 8;

            const rendered = await renderAllPagesAtScale(
              pdfJsDoc,
              rung.scale,
              controller.signal,
              (p, total) => {
                setProgress({
                  active: true,
                  value: Math.min(92, baseProgress + Math.round((p / total) * (70 / totalRungs))),
                  message:
                    language === 'hi'
                      ? `लक्ष्य ≤ ${parsedTargetKb} KB · प्रयास ${stepNum}/${totalRungs} · पेज ${p}/${total}`
                      : `Target ≤ ${parsedTargetKb} KB · Pass ${stepNum}/${totalRungs} · Page ${p}/${total}`,
                });
              },
            );

            try {
              const checkCandidate = async (q: number): Promise<Uint8Array> => {
                if (controller.signal.aborted) throw new Error('CANCELLED');
                const bytes = await encodePdfFromCanvases(rendered, q);
                if (!smallestOverall || bytes.byteLength < smallestOverall.byteLength) {
                  smallestOverall = bytes;
                }
                return bytes;
              };

              const initialBytes = await checkCandidate(rung.initialQuality);
              if (initialBytes.byteLength <= targetBytes) {
                bestUnderTarget = initialBytes;
                // If comfortably under target, try max quality at the same scale to maximize readability
                if (initialBytes.byteLength < targetBytes * 0.72 && rung.maxQuality > rung.initialQuality) {
                  const higherBytes = await checkCandidate(rung.maxQuality);
                  if (higherBytes.byteLength <= targetBytes) {
                    bestUnderTarget = higherBytes;
                  }
                }
                break;
              }

              // Re-use already rendered canvases at lower JPEG quality before dropping resolution
              const minBytes = await checkCandidate(rung.minQuality);
              if (minBytes.byteLength <= targetBytes) {
                bestUnderTarget = minBytes;
                let lowQ = rung.minQuality;
                let highQ = rung.initialQuality;
                for (let iter = 0; iter < 2; iter++) {
                  const midQ = Number(((lowQ + highQ) / 2).toFixed(3));
                  const midBytes = await checkCandidate(midQ);
                  if (midBytes.byteLength <= targetBytes) {
                    bestUnderTarget = midBytes;
                    lowQ = midQ;
                  } else {
                    highQ = midQ;
                  }
                }
                break;
              }
            } finally {
              releaseCanvases(rendered);
            }
          }
        } finally {
          await pdfJsDoc.destroy();
        }

        if (controller.signal.aborted) throw new Error('CANCELLED');
        setProgress({active: true, value: 96, message: t.processing});

        const chosen = bestUnderTarget ?? smallestOverall;
        if (!chosen) {
          throw new Error('Unable to compress PDF.');
        }
        candidateBytes = chosen;
        targetReached = bestUnderTarget !== null && candidateBytes.byteLength <= targetBytes;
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
      const fileName =
        preset === 'target' && parsedTargetKb !== null
          ? `${stripExtension(file.name)}_under_${parsedTargetKb}kb.pdf`
          : `${stripExtension(file.name)}_compressed.pdf`;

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
        targetBytes,
        targetReached,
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
    abortRef.current?.abort();
    setFile(null);
    setPageCount(0);
    setResult(null);
    setError(null);
    setWarning(null);
  };

  const presetCards: {id: CompressionPreset; title: string; desc: string; badge?: string}[] = [
    {
      id: 'target',
      title: language === 'hi' ? 'निश्चित KB (फ़ॉर्म)' : 'Exact KB Limit',
      desc:
        language === 'hi'
          ? 'SSC, UPSC, Railway, PAN/Aadhaar के लिए 50–500 KB या कस्टम साइज़।'
          : 'Auto-fit under 50, 100, 200, 500 KB or custom size for govt/exam forms.',
      badge: language === 'hi' ? 'लोकप्रिय' : 'Popular',
    },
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
  ];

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

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {presetCards.map((opt) => {
              const active = preset === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setPreset(opt.id);
                    setError(null);
                    setResult(null);
                  }}
                  className={`text-left rounded-2xl border p-4 transition ${
                    active
                      ? 'border-[#5B3DF5] bg-[#EFEAFF]/70 dark:bg-[#28204F]/70'
                      : 'border-[#EDE8FF] dark:border-[#2C2552] bg-white dark:bg-[#1B1636] hover:border-[#C4B5FD] dark:hover:border-[#43377A]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-bold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                      {opt.id === 'target' && <Target className="w-4 h-4 text-[#5B3DF5] dark:text-[#A78BFA] shrink-0" />}
                      <span>{opt.title}</span>
                    </p>
                    {opt.badge && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#5B3DF5] text-white shrink-0">
                        {opt.badge}
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{opt.desc}</p>
                </button>
              );
            })}
          </div>

          {preset === 'target' && (
            <div className="rounded-2xl border border-[#E6E0FA] dark:border-[#352C63] bg-white dark:bg-[#1B1636] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-bold text-[#17132B] dark:text-white">
                  {language === 'hi' ? 'लक्ष्य फ़ाइल साइज़ चुनें (KB में)' : 'Choose target file size (in KB)'}
                </p>
                <span className="text-[11px] text-[#6B638C] dark:text-[#A69DC9] tabular-nums">
                  {MIN_TARGET_KB}–{MAX_TARGET_KB} KB
                </span>
              </div>

              <div className="flex flex-wrap gap-2">
                {TARGET_KB_PRESETS.map((kb) => {
                  const selected = parsedTargetKb === kb;
                  return (
                    <button
                      key={kb}
                      type="button"
                      onClick={() => {
                        setTargetKbInput(String(kb));
                        setError(null);
                        setResult(null);
                      }}
                      className={`min-h-[40px] px-4 rounded-full text-xs font-bold border transition tabular-nums ${
                        selected
                          ? 'bg-[#5B3DF5] text-white border-[#5B3DF5] shadow-sm shadow-[#5B3DF5]/25'
                          : 'bg-[#F8F6FF] dark:bg-[#120E24] text-[#4C4370] dark:text-[#DDD6FE] border-[#E6E0FA] dark:border-[#352C63] hover:border-[#5B3DF5]'
                      }`}
                    >
                      ≤ {kb} KB
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2.5 max-w-xs">
                <label
                  htmlFor="target-kb-input"
                  className="text-xs font-semibold text-[#544B7A] dark:text-[#C4B5FD] whitespace-nowrap"
                >
                  {language === 'hi' ? 'कस्टम KB:' : 'Custom KB:'}
                </label>
                <input
                  id="target-kb-input"
                  type="number"
                  inputMode="numeric"
                  min={MIN_TARGET_KB}
                  max={MAX_TARGET_KB}
                  value={targetKbInput}
                  onChange={(e) => {
                    setTargetKbInput(e.target.value);
                    setError(null);
                    setResult(null);
                  }}
                  placeholder="150"
                  className="flex-1 min-h-[40px] px-3 rounded-xl border border-[#E6E0FA] dark:border-[#352C63] bg-[#F8F6FF] dark:bg-[#120E24] text-sm font-bold text-[#17132B] dark:text-white tabular-nums focus:outline-none focus:ring-2 focus:ring-[#5B3DF5]/30"
                />
                <span className="text-xs font-bold text-[#6B638C] dark:text-[#A69DC9]">KB</span>
              </div>

              {alreadyUnderTarget && parsedTargetKb !== null && (
                <p className="text-xs text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/60 rounded-xl px-3 py-2">
                  {language === 'hi'
                    ? `यह PDF पहले से ही ${parsedTargetKb} KB से छोटी है (${formatBytes(file.size)})।`
                    : `This PDF is already smaller than ${parsedTargetKb} KB (${formatBytes(file.size)}).`}
                </p>
              )}
            </div>
          )}

          {preset !== 'lossless' && (
            <p className="text-xs text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/60 rounded-xl px-3.5 py-2.5">
              {language === 'hi'
                ? 'नोट: Exact KB, Balanced और Maximum मोड पेजों को compressed images के रूप में सेव करते हैं (selectable text और लिंक नहीं रहेंगे)। टेक्स्ट सुरक्षित रखने के लिए Lossless चुनें।'
                : 'Note: Exact KB, Balanced, and Maximum modes convert pages to compressed images (selectable text and links will not be preserved). Use Lossless to keep text and vector quality.'}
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
              disabled={progress.active || (preset === 'target' && parsedTargetKb === null)}
              onClick={() => {
                void handleCompress();
              }}
              className="min-h-[48px] px-6 rounded-xl bg-[#5B3DF5] text-white text-sm font-bold hover:bg-[#4F32E0] active:scale-[0.98] transition disabled:opacity-50"
            >
              {preset === 'target' && parsedTargetKb !== null
                ? language === 'hi'
                  ? `≤ ${parsedTargetKb} KB में कम्प्रेस करें`
                  : `Compress under ${parsedTargetKb} KB`
                : t.compress.compressNow}
            </button>
          )}

          {result && result.targetBytes !== undefined && result.targetReached === true && (
            <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/30 px-3.5 py-2.5 flex items-center gap-2 text-xs font-semibold text-emerald-800 dark:text-emerald-200">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <span>
                {language === 'hi'
                  ? `लक्ष्य पूरा: ≤ ${Math.round(result.targetBytes / 1024)} KB (तैयार साइज़: ${formatBytes(result.outputSize)})`
                  : `Target met: ≤ ${Math.round(result.targetBytes / 1024)} KB (actual size: ${formatBytes(result.outputSize)})`}
              </span>
            </div>
          )}

          {result && result.targetBytes !== undefined && result.targetReached === false && (
            <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 px-3.5 py-2.5 flex items-start gap-2 text-xs text-amber-900 dark:text-amber-200">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700 dark:text-amber-400" />
              <span>
                {language === 'hi'
                  ? `${result.pageCount} पेजों के लिए ≤ ${Math.round(result.targetBytes / 1024)} KB तक जाना संभव नहीं हुआ; सबसे छोटा संभावित PDF (${formatBytes(result.outputSize)}) तैयार किया गया है।`
                  : `Could not reach ≤ ${Math.round(result.targetBytes / 1024)} KB for ${result.pageCount} page(s). Returning the smallest readable PDF achieved (${formatBytes(result.outputSize)}).`}
              </span>
            </div>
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
