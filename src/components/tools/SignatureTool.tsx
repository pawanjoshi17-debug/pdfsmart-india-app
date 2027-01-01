import React, {useEffect, useRef, useState} from 'react';
import {BookmarkPlus, ChevronLeft, ChevronRight, PenTool, RotateCcw, Trash2, Type, Upload} from 'lucide-react';
import {degrees, PDFDocument} from 'pdf-lib';
import {useApp} from '../../context/AppContext';
import {loadImageElement, stripExtension, validateImageFile, validatePdfFile} from '../../lib/fileUtils';
import {getVisualPageSize, loadPdfDocument, PdfLoadError, renderPdfPageToDataUrl, visualRectToPdfDraw} from '../../lib/pdfjs';
import {deleteSavedSignature, getSavedSignatures, saveSignatureToLocal} from '../../lib/storage';
import {SavedSignature} from '../../types';
import {FileDropzone} from '../common/FileDropzone';
import {ProgressOverlay} from '../common/ProgressOverlay';
import {ResultCard} from '../common/ResultCard';
import {ToolShell} from '../common/ToolShell';

type SigTab = 'draw' | 'type' | 'upload';

export const SignatureTool: React.FC = () => {
  const {t, language, addRecentFile} = useApp();
  const [sigTab, setSigTab] = useState<SigTab>('draw');
  const [inkColor, setInkColor] = useState('#0F172A');
  const [typedName, setTypedName] = useState('');
  const [sigDataUrl, setSigDataUrl] = useState<string | null>(null);
  const [savedSigs, setSavedSigs] = useState<SavedSignature[]>(() => getSavedSignatures());

  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [pageCount, setPageCount] = useState(0);
  const [targetPage, setTargetPage] = useState(1);
  const [pagePreview, setPagePreview] = useState<string | null>(null);
  const [pos, setPos] = useState({x: 0.65, y: 0.82}); // normalized center 0..1
  const [sigWidthPct, setSigWidthPct] = useState(26); // % of page width
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState({active: false, value: 0, message: ''});
  const [result, setResult] = useState<{blob: Blob; fileName: string; pageCount: number} | null>(null);

  const padRef = useRef<HTMLCanvasElement>(null);
  const drawingRef = useRef(false);
  const draggingSigRef = useRef(false);
  const pdfBytesRef = useRef<ArrayBuffer | null>(null);
  const uploadSigRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => {
      pdfBytesRef.current = null;
    };
  }, []);

  // Render typed signature preview to transparent PNG (supports English + Devanagari)
  useEffect(() => {
    if (sigTab !== 'type' || !typedName.trim()) return;
    const c = document.createElement('canvas');
    c.width = 560;
    c.height = 180;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.fillStyle = inkColor;
    ctx.font = 'italic 64px Georgia, "Noto Sans Devanagari", "Times New Roman", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(typedName.trim(), c.width / 2, c.height / 2);
    setSigDataUrl(c.toDataURL('image/png'));
  }, [sigTab, typedName, inkColor]);

  const clearPad = () => {
    const c = padRef.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    ctx?.clearRect(0, 0, c.width, c.height);
    setSigDataUrl(null);
  };

  const getPadCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const c = padRef.current!;
    const rect = c.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * c.width,
      y: ((e.clientY - rect.top) / rect.height) * c.height,
    };
  };

  const onPadDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const c = padRef.current;
    const ctx = c?.getContext('2d');
    if (!c || !ctx) return;
    drawingRef.current = true;
    const {x, y} = getPadCoords(e);
    ctx.strokeStyle = inkColor;
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y);
  };

  const onPadMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const ctx = padRef.current?.getContext('2d');
    if (!ctx) return;
    const {x, y} = getPadCoords(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const onPadUp = () => {
    if (!drawingRef.current || !padRef.current) return;
    drawingRef.current = false;
    setSigDataUrl(padRef.current.toDataURL('image/png'));
  };

  const handleUploadSig = async (files: FileList | null) => {
    if (!files || !files[0]) return;
    const file = files[0];
    const check = validateImageFile(file);
    if (!check.valid) {
      setError(t[check.errorKey as keyof typeof t] as string);
      return;
    }
    setError(null);
    const tempUrl = URL.createObjectURL(file);
    try {
      // Re-encode any supported image format (PNG/JPG/WebP/BMP/GIF) to a compact PNG for pdf-lib & localStorage safety
      const img = await loadImageElement(tempUrl);
      const maxW = 800;
      const scale = Math.min(1, maxW / Math.max(1, img.naturalWidth));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.naturalWidth * scale));
      c.height = Math.max(1, Math.round(img.naturalHeight * scale));
      const ctx = c.getContext('2d');
      if (!ctx) throw new Error('Canvas unavailable');
      ctx.drawImage(img, 0, 0, c.width, c.height);
      setSigDataUrl(c.toDataURL('image/png'));
    } catch {
      setError(t.errInvalidImage);
    } finally {
      URL.revokeObjectURL(tempUrl);
    }
  };

  const handleSaveSig = () => {
    if (!sigDataUrl) return;
    const res = saveSignatureToLocal({
      name: typedName.trim() || `Signature ${savedSigs.length + 1}`,
      dataUrl: sigDataUrl,
    });
    if (!res.saved) {
      setError(
        language === 'hi'
          ? 'ब्राउज़र स्टोरेज भर गया है। कृपया पुराने हस्ताक्षर हटाकर दोबारा सहेजें।'
          : 'Browser storage is full. Please delete an older saved signature and try again.',
      );
      return;
    }
    setSavedSigs((prev) => [res.item, ...prev].slice(0, 8));
  };

  const handleDeleteSig = (id: string) => {
    deleteSavedSignature(id);
    setSavedSigs((prev) => prev.filter((s) => s.id !== id));
  };

  const handleSelectPdf = async (files: File[]) => {
    const selected = files[0];
    if (!selected) return;
    setError(null);
    setResult(null);

    const check = await validatePdfFile(selected);
    if (!check.valid) {
      setError(t[check.errorKey as keyof typeof t] as string);
      return;
    }

    try {
      const bytes = await selected.arrayBuffer();
      const doc = await loadPdfDocument(bytes);
      setPageCount(doc.numPages);
      setTargetPage(doc.numPages); // Signatures usually go on the last page by default
      setPagePreview(await renderPdfPageToDataUrl(doc, doc.numPages, 0.9));
      await doc.destroy();
      pdfBytesRef.current = bytes;
      setPdfFile(selected);
    } catch (err) {
      if (err instanceof PdfLoadError && err.kind === 'password_required') setError(t.errEncryptedPdf);
      else setError(t.errCorruptedPdf);
    }
  };

  const changePage = async (next: number) => {
    if (!pdfBytesRef.current || next < 1 || next > pageCount) return;
    setTargetPage(next);
    try {
      const doc = await loadPdfDocument(pdfBytesRef.current);
      setPagePreview(await renderPdfPageToDataUrl(doc, next, 0.9));
      await doc.destroy();
    } catch {
      setError(t.errReadFailed);
    }
  };

  const updateSigPosFromEvent = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.max(0.05, Math.min(0.95, (e.clientX - rect.left) / rect.width));
    const y = Math.max(0.05, Math.min(0.95, (e.clientY - rect.top) / rect.height));
    setPos({x, y});
  };

  const onSigPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    draggingSigRef.current = true;
    updateSigPosFromEvent(e);
  };

  const onSigPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingSigRef.current) return;
    updateSigPosFromEvent(e);
  };

  const onSigPointerUp = () => {
    draggingSigRef.current = false;
  };

  const handleApplySignature = async () => {
    if (!pdfFile || !pdfBytesRef.current || !sigDataUrl) return;
    setError(null);
    setProgress({active: true, value: 25, message: t.processing});

    try {
      const pdfDoc = await PDFDocument.load(pdfBytesRef.current);
      const page = pdfDoc.getPage(targetPage - 1);
      const rawSize = page.getSize();
      const visual = getVisualPageSize(page);

      const resp = await fetch(sigDataUrl);
      const sigBytes = new Uint8Array(await resp.arrayBuffer());
      const embedded = sigDataUrl.startsWith('data:image/jpeg')
        ? await pdfDoc.embedJpg(sigBytes)
        : await pdfDoc.embedPng(sigBytes);

      const drawW = (visual.width * sigWidthPct) / 100;
      const drawH = (embedded.height / embedded.width) * drawW;
      const visX = pos.x * visual.width - drawW / 2;
      // Visual PDF coordinate y starts at bottom-left
      const visY = (1 - pos.y) * visual.height - drawH / 2;

      const mapped = visualRectToPdfDraw({x: visX, y: visY, width: drawW, height: drawH}, rawSize, visual.rotation);
      page.drawImage(embedded, {
        x: mapped.x,
        y: mapped.y,
        width: mapped.width,
        height: mapped.height,
        rotate: mapped.rotateDeg ? degrees(mapped.rotateDeg) : undefined,
      });

      setProgress({active: true, value: 85, message: t.processing});
      const outBytes = await pdfDoc.save();
      const blob = new Blob([new Uint8Array(outBytes)], {type: 'application/pdf'});
      const fileName = `${stripExtension(pdfFile.name)}_signed.pdf`;

      await addRecentFile({
        name: fileName,
        toolId: 'signature',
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

  return (
    <ToolShell toolId="signature" error={error}>
      {result ? (
        <ResultCard
          fileName={result.fileName}
          blob={result.blob}
          pageCount={result.pageCount}
          onReset={() => {
            setResult(null);
            setPdfFile(null);
            setPagePreview(null);
            pdfBytesRef.current = null;
          }}
        />
      ) : (
        <div className="space-y-5">
          {/* Step 1: Create or Pick Signature */}
          <div className="rounded-2xl border border-[#EDE8FF] dark:border-[#2C2552] bg-white dark:bg-[#1B1636] p-4 sm:p-5 shadow-lavender space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex items-center p-1 rounded-full bg-[#EFEAFF] dark:bg-[#241E46] gap-1">
                {(
                  [
                    {id: 'draw', label: t.signature.tabDraw, icon: <PenTool className="w-3.5 h-3.5" />},
                    {id: 'type', label: t.signature.tabType, icon: <Type className="w-3.5 h-3.5" />},
                    {id: 'upload', label: t.signature.tabUpload, icon: <Upload className="w-3.5 h-3.5" />},
                  ] as {id: SigTab; label: string; icon: React.ReactNode}[]
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setSigTab(tab.id)}
                    className={`min-h-[36px] px-3.5 rounded-full text-xs font-bold inline-flex items-center gap-1.5 transition ${
                      sigTab === tab.id
                        ? 'bg-[#5B3DF5] text-white shadow-sm shadow-[#5B3DF5]/25'
                        : 'text-[#544B7A] dark:text-[#C4B5FD] hover:text-[#17132B] dark:hover:text-white'
                    }`}
                  >
                    {tab.icon}
                    <span>{tab.label}</span>
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1.5">
                {['#0F172A', '#1D4ED8', '#DC2626'].map((c) => (
                  <button
                    key={c}
                    type="button"
                    aria-label={c}
                    onClick={() => setInkColor(c)}
                    className={`w-7 h-7 rounded-full border-2 ${
                      inkColor === c ? 'border-slate-900 dark:border-white scale-110' : 'border-transparent'
                    }`}
                    style={{backgroundColor: c}}
                  />
                ))}
              </div>
            </div>

            {sigTab === 'draw' && (
              <div className="space-y-2">
                <canvas
                  ref={padRef}
                  width={560}
                  height={180}
                  onPointerDown={onPadDown}
                  onPointerMove={onPadMove}
                  onPointerUp={onPadUp}
                  className="w-full h-40 rounded-2xl border-2 border-dashed border-[#A78BFA] bg-[#F8F6FF] dark:bg-slate-100 touch-none cursor-crosshair"
                />
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={clearPad}
                    className="min-h-[40px] px-4 rounded-full border border-[#E6E0FA] dark:border-[#352C63] text-xs font-bold text-[#4C4370] dark:text-[#DDD6FE] hover:bg-[#EFEAFF] dark:hover:bg-[#241E46] transition"
                  >
                    {t.signature.clearPad}
                  </button>
                  <button
                    type="button"
                    disabled={!sigDataUrl}
                    onClick={handleSaveSig}
                    className="min-h-[40px] px-4 rounded-full bg-[#5B3DF5] hover:bg-[#4F32E0] text-white text-xs font-bold disabled:opacity-40 inline-flex items-center gap-1.5 shadow-sm shadow-[#5B3DF5]/25 transition"
                  >
                    <BookmarkPlus className="w-3.5 h-3.5" />
                    <span>{t.signature.saveSignature}</span>
                  </button>
                </div>
              </div>
            )}

            {sigTab === 'type' && (
              <div className="space-y-3">
                <input
                  type="text"
                  value={typedName}
                  onChange={(e) => setTypedName(e.target.value)}
                  placeholder={t.signature.typePlaceholder}
                  className="w-full min-h-[44px] px-4 rounded-2xl border border-[#E6E0FA] dark:border-[#352C63] bg-[#F8F6FF] dark:bg-[#120E24] text-sm text-[#17132B] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#5B3DF5]/30"
                />
                {sigDataUrl && (
                  <div className="flex items-center justify-between gap-3 rounded-2xl bg-[#F8F6FF] dark:bg-slate-100 border border-[#EDE8FF] p-3">
                    <img src={sigDataUrl} alt="Typed signature" className="h-14 object-contain" />
                    <button
                      type="button"
                      onClick={handleSaveSig}
                      className="min-h-[40px] px-4 rounded-full bg-[#5B3DF5] text-white text-xs font-bold shrink-0"
                    >
                      {t.signature.saveSignature}
                    </button>
                  </div>
                )}
              </div>
            )}

            {sigTab === 'upload' && (
              <div>
                <input
                  ref={uploadSigRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => {
                    void handleUploadSig(e.target.files);
                    e.target.value = '';
                  }}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => uploadSigRef.current?.click()}
                  className="w-full min-h-[48px] rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  {t.signature.tabUpload} (PNG / JPG / WebP)
                </button>
              </div>
            )}

            {/* Saved Signatures */}
            {savedSigs.length > 0 && (
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
                <p className="text-xs font-bold text-slate-700 dark:text-slate-300">{t.signature.savedSignatures}</p>
                <div className="flex gap-2 overflow-x-auto pb-1">
                  {savedSigs.map((s) => (
                    <div
                      key={s.id}
                      className={`shrink-0 rounded-2xl border p-2 bg-[#F8F6FF] dark:bg-slate-100 flex items-center gap-2 transition ${
                        sigDataUrl === s.dataUrl
                          ? 'border-[#5B3DF5] ring-2 ring-[#5B3DF5]/20'
                          : 'border-[#E6E0FA]'
                      }`}
                    >
                      <button type="button" onClick={() => setSigDataUrl(s.dataUrl)} className="h-10">
                        <img src={s.dataUrl} alt={s.name} className="h-10 max-w-[110px] object-contain" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteSig(s.id)}
                        aria-label={t.delete}
                        className="text-[#8A82A8] hover:text-rose-600 p-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Step 2: Load PDF & Place Signature */}
          {!pdfFile ? (
            <FileDropzone
              accept="application/pdf,.pdf"
              label={t.selectPdf}
              onFilesSelected={(f) => {
                void handleSelectPdf(f);
              }}
            />
          ) : (
            <div className="rounded-2xl border border-[#EDE8FF] dark:border-[#2C2552] bg-white dark:bg-[#1B1636] p-4 sm:p-5 shadow-lavender space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs font-medium text-[#6B638C] dark:text-[#A69DC9]">{t.signature.placeHint}</p>
                <div className="flex items-center gap-2">
                  {pageCount > 1 && (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={targetPage <= 1}
                        aria-label={language === 'hi' ? 'पिछला पेज' : 'Previous page'}
                        onClick={() => {
                          void changePage(targetPage - 1);
                        }}
                        className="min-h-[36px] min-w-[36px] rounded-full border border-[#E6E0FA] dark:border-[#352C63] flex items-center justify-center disabled:opacity-30 text-[#4C4370] dark:text-[#DDD6FE]"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <span className="text-xs font-bold px-2 tabular-nums text-[#17132B] dark:text-white">
                        {targetPage}/{pageCount}
                      </span>
                      <button
                        type="button"
                        disabled={targetPage >= pageCount}
                        aria-label={language === 'hi' ? 'अगला पेज' : 'Next page'}
                        onClick={() => {
                          void changePage(targetPage + 1);
                        }}
                        className="min-h-[36px] min-w-[36px] rounded-full border border-[#E6E0FA] dark:border-[#352C63] flex items-center justify-center disabled:opacity-30 text-[#4C4370] dark:text-[#DDD6FE]"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                  <button
                    type="button"
                    aria-label={t.reset}
                    onClick={() => {
                      setPdfFile(null);
                      setPagePreview(null);
                      pdfBytesRef.current = null;
                    }}
                    className="min-h-[36px] px-2.5 rounded-full text-xs text-[#6B638C] hover:bg-[#EFEAFF] dark:hover:bg-[#241E46]"
                  >
                    <RotateCcw className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <span className="text-xs font-semibold text-[#544B7A] dark:text-[#C4B5FD] whitespace-nowrap">
                  {t.signature.scaleLabel}: {sigWidthPct}%
                </span>
                <input
                  type="range"
                  min={10}
                  max={55}
                  value={sigWidthPct}
                  onChange={(e) => setSigWidthPct(Number(e.target.value))}
                  className="flex-1 max-w-xs accent-[#5B3DF5]"
                />
              </div>

              <div className="flex justify-center bg-[#F8F6FF] dark:bg-[#120E24] border border-[#EAE4FF] dark:border-[#2B244E] rounded-2xl p-3 sm:p-4">
                <div
                  onPointerDown={onSigPointerDown}
                  onPointerMove={onSigPointerMove}
                  onPointerUp={onSigPointerUp}
                  onPointerCancel={onSigPointerUp}
                  className="relative inline-block touch-none select-none cursor-move shadow-lavender-lg bg-white rounded-xl overflow-hidden"
                >
                  {pagePreview && (
                    <img
                      src={pagePreview}
                      alt="PDF signature page"
                      className="block max-h-[480px] max-w-full w-auto pointer-events-none"
                    />
                  )}
                  {sigDataUrl && (
                    <div
                      className="absolute border-2 border-dashed border-[#A78BFA] bg-[#EFEAFF]/35 rounded-lg pointer-events-none"
                      style={{
                        width: `${sigWidthPct}%`,
                        left: `${pos.x * 100}%`,
                        top: `${pos.y * 100}%`,
                        transform: 'translate(-50%, -50%)',
                      }}
                    >
                      <span className="absolute -top-3 -right-2 px-2 py-0.5 rounded-full bg-[#5B3DF5] text-white text-[9px] font-bold inline-flex items-center gap-0.5 shadow-sm">
                        <PenTool className="w-2.5 h-2.5" />
                        {language === 'hi' ? 'बदलें' : 'Edit'}
                      </span>
                      <img src={sigDataUrl} alt="Placed signature" className="w-full h-auto block" />
                    </div>
                  )}
                </div>
              </div>

              <ProgressOverlay active={progress.active} progress={progress.value} message={progress.message} />

              <button
                type="button"
                disabled={progress.active || !sigDataUrl}
                onClick={() => {
                  void handleApplySignature();
                }}
                className="w-full sm:w-auto min-h-[48px] px-7 rounded-full bg-[#5B3DF5] hover:bg-[#4F32E0] text-white text-sm font-bold shadow-md shadow-[#5B3DF5]/25 disabled:opacity-50 transition"
              >
                {t.signature.applySignature}
              </button>
            </div>
          )}
        </div>
      )}
    </ToolShell>
  );
};
