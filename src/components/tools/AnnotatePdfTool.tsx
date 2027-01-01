import React, {useEffect, useRef, useState} from 'react';
import {ChevronLeft, ChevronRight, Highlighter, Pen, RotateCcw, Trash2, Type, Undo2} from 'lucide-react';
import {degrees, PDFDocument} from 'pdf-lib';
import {useApp} from '../../context/AppContext';
import {canvasToBlob, stripExtension, validatePdfFile} from '../../lib/fileUtils';
import {getVisualPageSize, loadPdfDocument, PdfLoadError, renderPdfPageToCanvas, visualRectToPdfDraw} from '../../lib/pdfjs';
import {FileDropzone} from '../common/FileDropzone';
import {ProgressOverlay} from '../common/ProgressOverlay';
import {ResultCard} from '../common/ResultCard';
import {ToolShell} from '../common/ToolShell';

type AnnotateTool = 'text' | 'highlight' | 'draw';

interface TextAnnotation {
  kind: 'text';
  x: number; // 0..1
  y: number; // 0..1
  text: string;
  color: string;
  fontSize: number; // relative px at 1000px width
}

interface HighlightAnnotation {
  kind: 'highlight';
  x: number;
  y: number;
  w: number;
  h: number;
  color: string;
}

interface StrokeAnnotation {
  kind: 'draw';
  points: {x: number; y: number}[];
  color: string;
  width: number;
}

type PageAnnotation = TextAnnotation | HighlightAnnotation | StrokeAnnotation;

const COLORS = ['#DC2626', '#0F172A', '#2563EB', '#16A34A', '#EAB308', '#EC4899'];

export const AnnotatePdfTool: React.FC = () => {
  const {t, language, addRecentFile} = useApp();
  const [file, setFile] = useState<File | null>(null);
  const [pageCount, setPageCount] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageBgUrl, setPageBgUrl] = useState<string | null>(null);
  const [pageDims, setPageDims] = useState({w: 600, h: 800});
  const [activeTool, setActiveTool] = useState<AnnotateTool>('draw');
  const [color, setColor] = useState('#DC2626');
  const [size, setSize] = useState(20);
  const [textValue, setTextValue] = useState('');
  const [annotationsByPage, setAnnotationsByPage] = useState<Record<number, PageAnnotation[]>>({});
  const [draftHighlight, setDraftHighlight] = useState<{x0: number; y0: number; x1: number; y1: number} | null>(null);
  const [draftStroke, setDraftStroke] = useState<{x: number; y: number}[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [progress, setProgress] = useState({active: false, value: 0, message: ''});
  const [result, setResult] = useState<{blob: Blob; fileName: string; pageCount: number} | null>(null);

  const pdfBytesRef = useRef<ArrayBuffer | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    return () => {
      pdfBytesRef.current = null;
    };
  }, []);

  const renderCurrentPageBg = async (bytes: ArrayBuffer, pageNum: number) => {
    const doc = await loadPdfDocument(bytes);
    const {canvas, width, height} = await renderPdfPageToCanvas(doc, pageNum, 1.4);
    setPageDims({w: width, h: height});
    setPageBgUrl(canvas.toDataURL('image/jpeg', 0.88));
    await doc.destroy();
  };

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
      const count = doc.numPages;
      await doc.destroy();

      pdfBytesRef.current = bytes;
      setFile(selected);
      setPageCount(count);
      setCurrentPage(1);
      setAnnotationsByPage({});
      await renderCurrentPageBg(bytes, 1);
    } catch (err) {
      if (err instanceof PdfLoadError && err.kind === 'password_required') setError(t.errEncryptedPdf);
      else setError(t.errCorruptedPdf);
    }
  };

  const goToPage = async (next: number) => {
    if (!pdfBytesRef.current || next < 1 || next > pageCount) return;
    setCurrentPage(next);
    try {
      await renderCurrentPageBg(pdfBytesRef.current, next);
    } catch {
      setError(t.errReadFailed);
    }
  };

  // Draw annotations on interactive overlay canvas
  const drawAnnotationsToContext = (
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    list: PageAnnotation[],
    extraHighlight?: {x0: number; y0: number; x1: number; y1: number} | null,
    extraStroke?: {x: number; y: number}[] | null,
  ) => {
    ctx.clearRect(0, 0, w, h);

    for (const ann of list) {
      if (ann.kind === 'highlight') {
        ctx.save();
        ctx.globalAlpha = 0.35;
        ctx.fillStyle = ann.color;
        ctx.fillRect(ann.x * w, ann.y * h, ann.w * w, ann.h * h);
        ctx.restore();
      } else if (ann.kind === 'draw' && ann.points.length > 0) {
        ctx.save();
        ctx.strokeStyle = ann.color;
        ctx.lineWidth = (ann.width / 1000) * w;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ann.points.forEach((pt, idx) => {
          if (idx === 0) ctx.moveTo(pt.x * w, pt.y * h);
          else ctx.lineTo(pt.x * w, pt.y * h);
        });
        ctx.stroke();
        ctx.restore();
      } else if (ann.kind === 'text') {
        ctx.save();
        const pxSize = Math.max(12, (ann.fontSize / 1000) * w);
        ctx.font = `600 ${pxSize}px "Inter", "Noto Sans Devanagari", sans-serif`;
        ctx.fillStyle = ann.color;
        ctx.textBaseline = 'top';
        ctx.fillText(ann.text, ann.x * w, ann.y * h);
        ctx.restore();
      }
    }

    if (extraHighlight) {
      ctx.save();
      ctx.globalAlpha = 0.35;
      ctx.fillStyle = color;
      const x = Math.min(extraHighlight.x0, extraHighlight.x1) * w;
      const y = Math.min(extraHighlight.y0, extraHighlight.y1) * h;
      const rw = Math.abs(extraHighlight.x1 - extraHighlight.x0) * w;
      const rh = Math.abs(extraHighlight.y1 - extraHighlight.y0) * h;
      ctx.fillRect(x, y, rw, rh);
      ctx.restore();
    }

    if (extraStroke && extraStroke.length > 0) {
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = (Math.max(3, size * 0.25) / 1000) * w;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      extraStroke.forEach((pt, idx) => {
        if (idx === 0) ctx.moveTo(pt.x * w, pt.y * h);
        else ctx.lineTo(pt.x * w, pt.y * h);
      });
      ctx.stroke();
      ctx.restore();
    }
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.width = pageDims.w;
    canvas.height = pageDims.h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    drawAnnotationsToContext(
      ctx,
      canvas.width,
      canvas.height,
      annotationsByPage[currentPage] || [],
      draftHighlight,
      draftStroke,
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [annotationsByPage, currentPage, pageDims, draftHighlight, draftStroke, color, size]);

  const getRelPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)),
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = getRelPoint(e);

    if (activeTool === 'text') {
      const content = textValue.trim();
      if (!content) return;
      const ann: TextAnnotation = {
        kind: 'text',
        x: pt.x,
        y: pt.y,
        text: content,
        color,
        fontSize: Math.max(16, size * 1.4),
      };
      setAnnotationsByPage((prev) => ({
        ...prev,
        [currentPage]: [...(prev[currentPage] || []), ann],
      }));
    } else if (activeTool === 'highlight') {
      setDraftHighlight({x0: pt.x, y0: pt.y, x1: pt.x, y1: pt.y});
    } else if (activeTool === 'draw') {
      setDraftStroke([pt]);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (activeTool === 'highlight' && draftHighlight) {
      const pt = getRelPoint(e);
      setDraftHighlight({...draftHighlight, x1: pt.x, y1: pt.y});
    } else if (activeTool === 'draw' && draftStroke) {
      const pt = getRelPoint(e);
      setDraftStroke((prev) => (prev ? [...prev, pt] : [pt]));
    }
  };

  const handlePointerUp = () => {
    if (activeTool === 'highlight' && draftHighlight) {
      const x = Math.min(draftHighlight.x0, draftHighlight.x1);
      const y = Math.min(draftHighlight.y0, draftHighlight.y1);
      const w = Math.abs(draftHighlight.x1 - draftHighlight.x0);
      const h = Math.abs(draftHighlight.y1 - draftHighlight.y0);
      if (w > 0.008 && h > 0.005) {
        const ann: HighlightAnnotation = {kind: 'highlight', x, y, w, h, color};
        setAnnotationsByPage((prev) => ({
          ...prev,
          [currentPage]: [...(prev[currentPage] || []), ann],
        }));
      }
      setDraftHighlight(null);
    } else if (activeTool === 'draw' && draftStroke) {
      if (draftStroke.length >= 2) {
        const ann: StrokeAnnotation = {
          kind: 'draw',
          points: draftStroke,
          color,
          width: Math.max(3, size * 0.25),
        };
        setAnnotationsByPage((prev) => ({
          ...prev,
          [currentPage]: [...(prev[currentPage] || []), ann],
        }));
      }
      setDraftStroke(null);
    }
  };

  const undoLast = () => {
    setAnnotationsByPage((prev) => {
      const list = prev[currentPage] || [];
      if (list.length === 0) return prev;
      return {...prev, [currentPage]: list.slice(0, -1)};
    });
  };

  const clearCurrentPage = () => {
    setAnnotationsByPage((prev) => ({...prev, [currentPage]: []}));
  };

  const handleSaveAnnotatedPdf = async () => {
    if (!file || !pdfBytesRef.current) return;
    setError(null);
    setProgress({active: true, value: 15, message: t.processing});

    try {
      const pdfDoc = await PDFDocument.load(pdfBytesRef.current);
      const pages = pdfDoc.getPages();

      for (let i = 0; i < pages.length; i++) {
        const pNum = i + 1;
        const anns = annotationsByPage[pNum];
        if (!anns || anns.length === 0) continue;

        setProgress({
          active: true,
          value: Math.round(((i + 0.5) / pages.length) * 85),
          message: `${t.page} ${pNum}/${pages.length}`,
        });

        const page = pages[i];
        const rawSize = page.getSize();
        const visual = getVisualPageSize(page);
        // Render transparent high-res PNG overlay so Hindi/Unicode text + highlights + smooth curves embed faithfully
        const overlay = document.createElement('canvas');
        const scale = 2;
        overlay.width = Math.max(1, Math.round(visual.width * scale));
        overlay.height = Math.max(1, Math.round(visual.height * scale));
        const octx = overlay.getContext('2d');
        if (octx) {
          drawAnnotationsToContext(octx, overlay.width, overlay.height, anns);
          const pngBlob = await canvasToBlob(overlay, 'image/png', 1);
          const pngBytes = new Uint8Array(await pngBlob.arrayBuffer());
          const pngImg = await pdfDoc.embedPng(pngBytes);
          const mapped = visualRectToPdfDraw(
            {x: 0, y: 0, width: visual.width, height: visual.height},
            rawSize,
            visual.rotation,
          );
          page.drawImage(pngImg, {
            x: mapped.x,
            y: mapped.y,
            width: mapped.width,
            height: mapped.height,
            rotate: mapped.rotateDeg ? degrees(mapped.rotateDeg) : undefined,
          });
        }
      }

      const outBytes = await pdfDoc.save();
      const blob = new Blob([new Uint8Array(outBytes)], {type: 'application/pdf'});
      const fileName = `${stripExtension(file.name)}_annotated.pdf`;

      await addRecentFile({
        name: fileName,
        toolId: 'annotate-pdf',
        mimeType: 'application/pdf',
        size: blob.size,
        pageCount,
        blob,
      });

      setResult({blob, fileName, pageCount});
    } catch (err: unknown) {
      if ((err as Error)?.message?.toLowerCase().includes('encrypted')) setError(t.errEncryptedPdf);
      else setError(t.errGeneric);
    } finally {
      setProgress({active: false, value: 0, message: ''});
    }
  };

  const resetAll = () => {
    setFile(null);
    setPageBgUrl(null);
    setAnnotationsByPage({});
    setResult(null);
    setError(null);
    pdfBytesRef.current = null;
  };

  const currentAnns = annotationsByPage[currentPage] || [];

  return (
    <ToolShell toolId="annotate-pdf" error={error} warning={warning}>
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
          {/* Toolbar */}
          <div className="rounded-2xl border border-[#EDE8FF] dark:border-[#2C2552] bg-white dark:bg-[#1B1636] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                {(
                  [
                    {id: 'draw', label: t.annotate.toolDraw, icon: <Pen className="w-4 h-4" />},
                    {id: 'highlight', label: t.annotate.toolHighlight, icon: <Highlighter className="w-4 h-4" />},
                    {id: 'text', label: t.annotate.toolText, icon: <Type className="w-4 h-4" />},
                  ] as {id: AnnotateTool; label: string; icon: React.ReactNode}[]
                ).map((btn) => (
                  <button
                    key={btn.id}
                    type="button"
                    onClick={() => {
                      setActiveTool(btn.id);
                      if (btn.id === 'highlight') setColor('#EAB308');
                    }}
                    className={`min-h-[42px] px-3 rounded-xl text-xs font-semibold border inline-flex items-center gap-1.5 transition ${
                      activeTool === btn.id
                        ? 'bg-[#5B3DF5] text-white border-[#5B3DF5] shadow-sm shadow-[#5B3DF5]/25'
                        : 'border-[#EDE8FF] dark:border-slate-700 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {btn.icon}
                    <span>{btn.label}</span>
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={currentAnns.length === 0}
                  onClick={undoLast}
                  aria-label={t.undo}
                  className="min-h-[40px] px-3 rounded-xl border border-[#EDE8FF] dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 disabled:opacity-40 inline-flex items-center gap-1"
                >
                  <Undo2 className="w-4 h-4" />
                  <span>{t.undo}</span>
                </button>
                <button
                  type="button"
                  disabled={currentAnns.length === 0}
                  onClick={clearCurrentPage}
                  className="min-h-[40px] px-3 rounded-xl border border-[#EDE8FF] dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 disabled:opacity-40 inline-flex items-center gap-1"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{t.annotate.clearPage}</span>
                </button>
                <button
                  type="button"
                  onClick={resetAll}
                  className="min-h-[40px] px-3 rounded-xl text-xs font-semibold text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-slate-100 dark:border-[#2C2552]">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-medium text-slate-500 mr-1">{t.annotate.color}:</span>
                {COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    aria-label={c}
                    onClick={() => setColor(c)}
                    className={`w-7 h-7 rounded-full border-2 transition ${
                      color === c ? 'border-slate-900 dark:border-white scale-110' : 'border-transparent'
                    }`}
                    style={{backgroundColor: c}}
                  />
                ))}
              </div>

              <div className="flex items-center gap-2">
                <span className="text-xs font-medium text-slate-500">{t.annotate.size}:</span>
                <input
                  type="range"
                  min={10}
                  max={40}
                  value={size}
                  onChange={(e) => setSize(Number(e.target.value))}
                  className="w-28 accent-[#5B3DF5]"
                />
              </div>

              {activeTool === 'text' && (
                <input
                  type="text"
                  value={textValue}
                  onChange={(e) => setTextValue(e.target.value)}
                  placeholder={t.annotate.textInputPlaceholder}
                  className="flex-1 min-w-[200px] min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
                />
              )}
            </div>

            <p className="text-xs text-slate-500 dark:text-slate-400">
              {activeTool === 'text'
                ? t.annotate.tapToPlaceHint
                : activeTool === 'highlight'
                  ? t.annotate.dragToHighlightHint
                  : t.annotate.drawHint}
            </p>
          </div>

          {/* Interactive Page Canvas */}
          <div className="rounded-2xl border border-[#EDE8FF] dark:border-[#2C2552] bg-slate-100 dark:bg-slate-950 p-3 sm:p-5 flex flex-col items-center gap-3">
            {pageCount > 1 && (
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  disabled={currentPage <= 1}
                  aria-label={language === 'hi' ? 'पिछला पेज' : 'Previous page'}
                  onClick={() => {
                    void goToPage(currentPage - 1);
                  }}
                  className="min-h-[40px] min-w-[40px] rounded-xl bg-white dark:bg-[#1B1636] border border-[#EDE8FF] dark:border-[#2C2552] flex items-center justify-center disabled:opacity-30"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="text-xs font-bold text-slate-700 dark:text-slate-200 tabular-nums">
                  {t.page} {currentPage} / {pageCount}
                </span>
                <button
                  type="button"
                  disabled={currentPage >= pageCount}
                  aria-label={language === 'hi' ? 'अगला पेज' : 'Next page'}
                  onClick={() => {
                    void goToPage(currentPage + 1);
                  }}
                  className="min-h-[40px] min-w-[40px] rounded-xl bg-white dark:bg-[#1B1636] border border-[#EDE8FF] dark:border-[#2C2552] flex items-center justify-center disabled:opacity-30"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}

            <div
              ref={stageRef}
              className="relative inline-block max-w-full shadow-md rounded-lg overflow-hidden bg-white"
            >
              {pageBgUrl && (
                <img
                  src={pageBgUrl}
                  alt={`${t.page} ${currentPage}`}
                  className="block max-w-full max-h-[600px] w-auto h-auto select-none pointer-events-none"
                />
              )}
              <canvas
                ref={canvasRef}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                className="absolute inset-0 w-full h-full touch-none cursor-crosshair"
              />
            </div>
          </div>

          <ProgressOverlay active={progress.active} progress={progress.value} message={progress.message} />

          <button
            type="button"
            disabled={progress.active}
            onClick={() => {
              void handleSaveAnnotatedPdf();
            }}
            className="min-h-[48px] px-6 rounded-xl bg-[#5B3DF5] text-white text-sm font-bold hover:bg-[#4F32E0] active:scale-[0.98] transition"
          >
            {t.annotate.exportAnnotated}
          </button>
        </>
      )}
    </ToolShell>
  );
};
