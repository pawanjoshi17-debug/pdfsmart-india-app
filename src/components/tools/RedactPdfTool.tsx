import React, {useEffect, useRef, useState} from 'react';
import {ChevronLeft, ChevronRight, Eraser, EyeOff, RotateCcw, ShieldAlert, Undo2} from 'lucide-react';
import {PDFDocument} from 'pdf-lib';
import {useApp} from '../../context/AppContext';
import {canvasToBlob, formatBytes, stripExtension, validatePdfFile} from '../../lib/fileUtils';
import {loadPdfDocument, PdfLoadError, renderPdfPageToCanvas, renderPdfPageToDataUrl} from '../../lib/pdfjs';
import {FileDropzone} from '../common/FileDropzone';
import {ProgressOverlay} from '../common/ProgressOverlay';
import {ResultCard} from '../common/ResultCard';
import {ToolShell} from '../common/ToolShell';

interface RedactBox {
  x: number; // normalized 0..1
  y: number;
  w: number;
  h: number;
  color: '#000000' | '#FFFFFF';
}

export const RedactPdfTool: React.FC = () => {
  const {t, language, addRecentFile} = useApp();
  const [file, setFile] = useState<File | null>(null);
  const [pageCount, setPageCount] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageUrl, setPageUrl] = useState<string | null>(null);
  const [boxesByPage, setBoxesByPage] = useState<Record<number, RedactBox[]>>({});
  const [maskColor, setMaskColor] = useState<'#000000' | '#FFFFFF'>('#000000');
  const [draftBox, setDraftBox] = useState<RedactBox | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState({active: false, value: 0, message: ''});
  const [result, setResult] = useState<{blob: Blob; fileName: string; pageCount: number} | null>(null);

  const pdfBytesRef = useRef<ArrayBuffer | null>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const dragStartRef = useRef<{x: number; y: number} | null>(null);

  useEffect(() => {
    return () => {
      pdfBytesRef.current = null;
    };
  }, []);

  const totalRedactions = (Object.values(boxesByPage) as RedactBox[][]).reduce((s, list) => s + list.length, 0);
  const currentBoxes = boxesByPage[currentPage] || [];

  const loadPagePreview = async (bytes: ArrayBuffer, pageNum: number) => {
    const doc = await loadPdfDocument(bytes);
    try {
      const url = await renderPdfPageToDataUrl(doc, pageNum, 1.35, 'image/jpeg', 0.85);
      setPageUrl(url);
    } finally {
      await doc.destroy();
    }
  };

  const handleSelectFile = async (files: File[]) => {
    const selected = files[0];
    if (!selected) return;
    setError(null);
    setResult(null);
    setBoxesByPage({});
    setDraftBox(null);

    const check = await validatePdfFile(selected);
    if (!check.valid) {
      setError(t[check.errorKey as keyof typeof t] as string);
      return;
    }

    try {
      const bytes = await selected.arrayBuffer();
      const doc = await loadPdfDocument(bytes);
      const count = doc.numPages;
      const preview = await renderPdfPageToDataUrl(doc, 1, 1.35, 'image/jpeg', 0.85);
      await doc.destroy();

      pdfBytesRef.current = bytes;
      setFile(selected);
      setPageCount(count);
      setCurrentPage(1);
      setPageUrl(preview);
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

  const goToPage = async (nextPage: number) => {
    if (!pdfBytesRef.current || nextPage < 1 || nextPage > pageCount || nextPage === currentPage) return;
    try {
      setCurrentPage(nextPage);
      setDraftBox(null);
      await loadPagePreview(pdfBytesRef.current, nextPage);
    } catch {
      setError(t.errGeneric);
    }
  };

  const getRelativePoint = (clientX: number, clientY: number): {x: number; y: number} | null => {
    const el = overlayRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    return {
      x: Math.min(1, Math.max(0, (clientX - rect.left) / rect.width)),
      y: Math.min(1, Math.max(0, (clientY - rect.top) / rect.height)),
    };
  };

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const pt = getRelativePoint(e.clientX, e.clientY);
    if (!pt) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStartRef.current = pt;
    setDraftBox({x: pt.x, y: pt.y, w: 0, h: 0, color: maskColor});
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStartRef.current) return;
    const pt = getRelativePoint(e.clientX, e.clientY);
    if (!pt) return;
    const sx = dragStartRef.current.x;
    const sy = dragStartRef.current.y;
    setDraftBox({
      x: Math.min(sx, pt.x),
      y: Math.min(sy, pt.y),
      w: Math.abs(pt.x - sx),
      h: Math.abs(pt.y - sy),
      color: maskColor,
    });
  };

  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStartRef.current) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    dragStartRef.current = null;
    if (draftBox && draftBox.w >= 0.015 && draftBox.h >= 0.01) {
      setBoxesByPage((prev) => ({
        ...prev,
        [currentPage]: [...(prev[currentPage] || []), draftBox],
      }));
    }
    setDraftBox(null);
  };

  const handleUndo = () => {
    setBoxesByPage((prev) => {
      const list = prev[currentPage] || [];
      if (list.length === 0) return prev;
      return {...prev, [currentPage]: list.slice(0, -1)};
    });
  };

  const handleClearPage = () => {
    setBoxesByPage((prev) => ({...prev, [currentPage]: []}));
  };

  const handleExportRedacted = async () => {
    if (!file || !pdfBytesRef.current) return;
    if (totalRedactions === 0) {
      setError(
        language === 'hi'
          ? 'कृपया छिपाने वाले हिस्से पर उंगली या माउस से खींचकर कम से कम एक मास्क बॉक्स बनाएँ।'
          : 'Please drag across the page to draw at least one redaction box over sensitive data.',
      );
      return;
    }

    setError(null);
    setProgress({active: true, value: 8, message: t.processing});

    try {
      const pdfJsDoc = await loadPdfDocument(pdfBytesRef.current);
      const outDoc = await PDFDocument.create();
      const totalPages = pdfJsDoc.numPages;

      try {
        for (let p = 1; p <= totalPages; p++) {
          setProgress({
            active: true,
            value: Math.round(((p - 0.3) / totalPages) * 88) + 5,
            message: `${t.page} ${p}/${totalPages}`,
          });

          const pageProxy = await pdfJsDoc.getPage(p);
          const origVp = pageProxy.getViewport({scale: 1});
          pageProxy.cleanup();

          const {canvas} = await renderPdfPageToCanvas(pdfJsDoc, p, 2.0);
          const ctx = canvas.getContext('2d');
          const boxes = boxesByPage[p] || [];

          // Burn opaque solid rectangles directly into pixels so underlying text cannot be recovered
          if (ctx && boxes.length > 0) {
            for (const b of boxes) {
              ctx.fillStyle = b.color;
              ctx.fillRect(b.x * canvas.width, b.y * canvas.height, b.w * canvas.width, b.h * canvas.height);
            }
          }

          const jpgBlob = await canvasToBlob(canvas, 'image/jpeg', 0.9);
          const jpgBytes = new Uint8Array(await jpgBlob.arrayBuffer());
          canvas.width = 0;
          canvas.height = 0;

          const embedded = await outDoc.embedJpg(jpgBytes);
          const outPage = outDoc.addPage([origVp.width, origVp.height]);
          outPage.drawImage(embedded, {
            x: 0,
            y: 0,
            width: origVp.width,
            height: origVp.height,
          });
        }
      } finally {
        await pdfJsDoc.destroy();
      }

      const outBytes = await outDoc.save({useObjectStreams: true});
      const blob = new Blob([new Uint8Array(outBytes)], {type: 'application/pdf'});
      const fileName = `${stripExtension(file.name)}_redacted.pdf`;

      await addRecentFile({
        name: fileName,
        toolId: 'redact-pdf',
        mimeType: 'application/pdf',
        size: blob.size,
        originalSize: file.size,
        pageCount: totalPages,
        blob,
      });

      setResult({blob, fileName, pageCount: totalPages});
    } catch {
      setError(t.errGeneric);
    } finally {
      setProgress({active: false, value: 0, message: ''});
    }
  };

  const resetAll = () => {
    pdfBytesRef.current = null;
    setFile(null);
    setPageCount(0);
    setCurrentPage(1);
    setPageUrl(null);
    setBoxesByPage({});
    setDraftBox(null);
    setResult(null);
    setError(null);
  };

  return (
    <ToolShell toolId="redact-pdf" error={error}>
      <ProgressOverlay active={progress.active} progress={progress.value} message={progress.message} />

      {!file ? (
        <FileDropzone
          accept="application/pdf,.pdf"
          label={t.selectPdf}
          onFilesSelected={(f) => {
            void handleSelectFile(f);
          }}
        />
      ) : result ? (
        <ResultCard
          fileName={result.fileName}
          blob={result.blob}
          originalSize={file.size}
          pageCount={result.pageCount}
          onReset={resetAll}
        />
      ) : (
        <div className="space-y-4">
          {/* File header */}
          <div className="rounded-2xl border border-[#EDE8FF] dark:border-[#2C2552] bg-white dark:bg-[#1B1636] p-4 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-bold text-[#17132B] dark:text-white truncate">{file.name}</p>
              <p className="text-xs text-[#6B638C] dark:text-[#A69DC9] tabular-nums">
                {formatBytes(file.size)} · {pageCount} {t.pages} · {totalRedactions}{' '}
                {language === 'hi' ? 'मास्क बॉक्स' : 'mask box(es)'}
              </p>
            </div>
            <button
              type="button"
              onClick={resetAll}
              className="min-h-[38px] px-3 rounded-xl text-xs font-semibold text-[#6B638C] dark:text-[#A69DC9] hover:bg-[#EFEAFF] dark:hover:bg-[#241E46] inline-flex items-center gap-1.5 shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{t.reset}</span>
            </button>
          </div>

          {/* Honest permanent redaction notice */}
          <div className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/30 px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-amber-700 dark:text-amber-400" />
            <span className="leading-relaxed">
              {language === 'hi'
                ? 'सुरक्षित स्थायी मास्क: निर्यात करते समय सभी पेज इमेज के रूप में flatten हो जाते हैं, ताकि छिपाए गए आधार नंबर, फ़ोन या बैंक विवरण कोई भी वापस न निकाल सके।'
                : 'Permanent masking: On export, masked boxes are burned directly into flattened page images so hidden Aadhaar digits, phone numbers, or account info cannot be copied or recovered.'}
            </span>
          </div>

          {/* Controls */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-[#EDE8FF] dark:border-[#2C2552] bg-white dark:bg-[#1B1636] p-3">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-[#544B7A] dark:text-[#C4B5FD]">
                {language === 'hi' ? 'मास्क रंग:' : 'Mask:'}
              </span>
              <button
                type="button"
                onClick={() => setMaskColor('#000000')}
                aria-label={language === 'hi' ? 'काला मास्क' : 'Black mask'}
                className={`min-h-[34px] px-3 rounded-full text-xs font-bold border inline-flex items-center gap-1.5 ${
                  maskColor === '#000000'
                    ? 'border-[#5B3DF5] bg-[#17132B] text-white'
                    : 'border-[#E6E0FA] dark:border-[#352C63] bg-white dark:bg-[#120E24] text-[#4C4370] dark:text-[#DDD6FE]'
                }`}
              >
                <span className="w-3 h-3 rounded-full bg-black border border-white/40" />
                <span>{language === 'hi' ? 'काला' : 'Black'}</span>
              </button>
              <button
                type="button"
                onClick={() => setMaskColor('#FFFFFF')}
                aria-label={language === 'hi' ? 'सफ़ेद मास्क' : 'White mask'}
                className={`min-h-[34px] px-3 rounded-full text-xs font-bold border inline-flex items-center gap-1.5 ${
                  maskColor === '#FFFFFF'
                    ? 'border-[#5B3DF5] bg-[#EFEAFF] text-[#5B3DF5]'
                    : 'border-[#E6E0FA] dark:border-[#352C63] bg-white dark:bg-[#120E24] text-[#4C4370] dark:text-[#DDD6FE]'
                }`}
              >
                <span className="w-3 h-3 rounded-full bg-white border border-slate-400" />
                <span>{language === 'hi' ? 'सफ़ेद' : 'White'}</span>
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={currentBoxes.length === 0}
                onClick={handleUndo}
                className="min-h-[34px] px-3 rounded-full border border-[#E6E0FA] dark:border-[#352C63] text-xs font-bold text-[#4C4370] dark:text-[#DDD6FE] inline-flex items-center gap-1 disabled:opacity-40"
              >
                <Undo2 className="w-3.5 h-3.5" />
                <span>{language === 'hi' ? 'पूर्ववत' : 'Undo'}</span>
              </button>
              <button
                type="button"
                disabled={currentBoxes.length === 0}
                onClick={handleClearPage}
                className="min-h-[34px] px-3 rounded-full border border-[#E6E0FA] dark:border-[#352C63] text-xs font-bold text-[#6B638C] dark:text-[#A69DC9] inline-flex items-center gap-1 disabled:opacity-40"
              >
                <Eraser className="w-3.5 h-3.5" />
                <span>{language === 'hi' ? 'पेज साफ़' : 'Clear Page'}</span>
              </button>
            </div>
          </div>

          {/* Interactive Page Canvas */}
          <div className="rounded-2xl border border-[#EDE8FF] dark:border-[#2C2552] bg-[#F8F6FF] dark:bg-[#120E24] p-3 sm:p-4 space-y-3">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-[#544B7A] dark:text-[#C4B5FD]">
                {language === 'hi'
                  ? 'छिपाने वाले हिस्से पर खींचकर बॉक्स बनाएँ'
                  : 'Drag over sensitive areas to draw mask boxes'}
              </span>
              {pageCount > 1 && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={currentPage <= 1}
                    onClick={() => {
                      void goToPage(currentPage - 1);
                    }}
                    aria-label={language === 'hi' ? 'पिछला पेज' : 'Previous page'}
                    className="min-h-[32px] min-w-[32px] rounded-full bg-white dark:bg-[#1B1636] border border-[#E6E0FA] dark:border-[#352C63] flex items-center justify-center disabled:opacity-40"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <span className="font-bold text-[#17132B] dark:text-white tabular-nums px-1">
                    {currentPage}/{pageCount}
                  </span>
                  <button
                    type="button"
                    disabled={currentPage >= pageCount}
                    onClick={() => {
                      void goToPage(currentPage + 1);
                    }}
                    aria-label={language === 'hi' ? 'अगला पेज' : 'Next page'}
                    className="min-h-[32px] min-w-[32px] rounded-full bg-white dark:bg-[#1B1636] border border-[#E6E0FA] dark:border-[#352C63] flex items-center justify-center disabled:opacity-40"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>

            {pageUrl && (
              <div className="flex justify-center">
                <div
                  ref={overlayRef}
                  onPointerDown={onPointerDown}
                  onPointerMove={onPointerMove}
                  onPointerUp={onPointerUp}
                  onPointerCancel={onPointerUp}
                  className="relative inline-block max-w-full touch-none select-none cursor-crosshair rounded-xl overflow-hidden shadow-md border border-[#E6E0FA] dark:border-[#352C63] bg-white"
                >
                  <img
                    src={pageUrl}
                    alt={`${t.page} ${currentPage}`}
                    draggable={false}
                    className="block max-w-full max-h-[60vh] h-auto pointer-events-none"
                  />
                  {currentBoxes.map((b, idx) => (
                    <div
                      key={idx}
                      style={{
                        left: `${b.x * 100}%`,
                        top: `${b.y * 100}%`,
                        width: `${b.w * 100}%`,
                        height: `${b.h * 100}%`,
                        backgroundColor: b.color,
                      }}
                      className={`absolute pointer-events-none ${
                        b.color === '#FFFFFF' ? 'border border-dashed border-slate-400' : ''
                      }`}
                    />
                  ))}
                  {draftBox && (
                    <div
                      style={{
                        left: `${draftBox.x * 100}%`,
                        top: `${draftBox.y * 100}%`,
                        width: `${draftBox.w * 100}%`,
                        height: `${draftBox.h * 100}%`,
                        backgroundColor: draftBox.color,
                        opacity: 0.8,
                      }}
                      className="absolute pointer-events-none border-2 border-[#5B3DF5]"
                    />
                  )}
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            disabled={totalRedactions === 0 || progress.active}
            onClick={() => {
              void handleExportRedacted();
            }}
            className="w-full min-h-[48px] px-6 rounded-xl bg-[#5B3DF5] hover:bg-[#4F32E0] text-white text-sm font-bold shadow-md shadow-[#5B3DF5]/25 disabled:opacity-40 inline-flex items-center justify-center gap-2 transition"
          >
            <EyeOff className="w-4 h-4" />
            <span>
              {language === 'hi'
                ? `स्थायी रूप से मास्क करके PDF बनाएँ (${totalRedactions})`
                : `Export Permanently Redacted PDF (${totalRedactions})`}
            </span>
          </button>
        </div>
      )}
    </ToolShell>
  );
};
