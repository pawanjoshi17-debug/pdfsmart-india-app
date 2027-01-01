import React, {useEffect, useRef, useState} from 'react';
import {FileText, Image as ImageIcon, RotateCcw, Type} from 'lucide-react';
import {degrees, PDFDocument} from 'pdf-lib';
import {useApp} from '../../context/AppContext';
import {canvasToBlob, formatBytes, loadImageElement, stripExtension, validateImageFile, validatePdfFile} from '../../lib/fileUtils';
import {getVisualPageSize, loadPdfDocument, PdfLoadError, renderPdfPageToDataUrl, visualRectToPdfDraw} from '../../lib/pdfjs';
import {FileDropzone} from '../common/FileDropzone';
import {ProgressOverlay} from '../common/ProgressOverlay';
import {ResultCard} from '../common/ResultCard';
import {ToolShell} from '../common/ToolShell';

type WatermarkMode = 'text' | 'image';
type WatermarkPos = 'center' | 'tiled' | 'topRight' | 'bottomRight';

export const WatermarkTool: React.FC = () => {
  const {t, addRecentFile} = useApp();
  const [file, setFile] = useState<File | null>(null);
  const [pageCount, setPageCount] = useState(0);
  const [previewBg, setPreviewBg] = useState<string | null>(null);
  const [mode, setMode] = useState<WatermarkMode>('text');
  const [text, setText] = useState('CONFIDENTIAL');
  const [color, setColor] = useState('#DC2626');
  const [fontSize, setFontSize] = useState(44);
  const [opacity, setOpacity] = useState(0.28);
  const [rotation, setRotation] = useState(-35);
  const [position, setPosition] = useState<WatermarkPos>('center');
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [progress, setProgress] = useState({active: false, value: 0, message: ''});
  const [result, setResult] = useState<{blob: Blob; fileName: string; pageCount: number} | null>(null);
  const logoInputRef = useRef<HTMLInputElement>(null);
  const logoUrlRef = useRef<string | null>(null);

  useEffect(() => {
    logoUrlRef.current = logoUrl;
  }, [logoUrl]);

  useEffect(() => {
    return () => {
      if (logoUrlRef.current) URL.revokeObjectURL(logoUrlRef.current);
    };
  }, []);

  const handleSelectPdf = async (files: File[]) => {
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
      setPreviewBg(await renderPdfPageToDataUrl(doc, 1, 0.7));
      setFile(selected);
      await doc.destroy();
    } catch (err) {
      if (err instanceof PdfLoadError && err.kind === 'password_required') setError(t.errEncryptedPdf);
      else setError(t.errCorruptedPdf);
    }
  };

  const handleSelectLogo = (files: FileList | null) => {
    if (!files || !files[0]) return;
    const check = validateImageFile(files[0]);
    if (!check.valid) {
      setError(t[check.errorKey as keyof typeof t] as string);
      return;
    }
    if (logoUrl) URL.revokeObjectURL(logoUrl);
    setLogoUrl(URL.createObjectURL(files[0]));
    setError(null);
  };

  const createWatermarkOverlayPng = async (pageW: number, pageH: number): Promise<Uint8Array> => {
    const scale = 2;
    const w = Math.max(100, Math.round(pageW * scale));
    const h = Math.max(100, Math.round(pageH * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable');

    ctx.globalAlpha = opacity;
    const rad = (rotation * Math.PI) / 180;

    if (mode === 'text') {
      const scaledFont = Math.round((fontSize / 595) * w);
      ctx.font = `700 ${scaledFont}px "Inter", "Noto Sans Devanagari", sans-serif`;
      ctx.fillStyle = color;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      const drawAt = (cx: number, cy: number) => {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(rad);
        ctx.fillText(text || 'WATERMARK', 0, 0);
        ctx.restore();
      };

      if (position === 'tiled') {
        for (let r = 0; r < 3; r++) {
          for (let c = 0; c < 2; c++) {
            drawAt((w / 2) * (c + 0.5), (h / 3) * (r + 0.5));
          }
        }
      } else if (position === 'topRight') {
        drawAt(w * 0.76, h * 0.14);
      } else if (position === 'bottomRight') {
        drawAt(w * 0.76, h * 0.88);
      } else {
        drawAt(w / 2, h / 2);
      }
    } else if (logoUrl) {
      const img = await loadImageElement(logoUrl);
      const targetW = w * Math.min(0.65, Math.max(0.15, fontSize / 100));
      const targetH = (img.naturalHeight / img.naturalWidth) * targetW;

      const drawLogoAt = (cx: number, cy: number) => {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(rad);
        ctx.drawImage(img, -targetW / 2, -targetH / 2, targetW, targetH);
        ctx.restore();
      };

      if (position === 'tiled') {
        for (let r = 0; r < 3; r++) {
          for (let c = 0; c < 2; c++) {
            drawLogoAt((w / 2) * (c + 0.5), (h / 3) * (r + 0.5));
          }
        }
      } else if (position === 'topRight') {
        drawLogoAt(w * 0.78, h * 0.14);
      } else if (position === 'bottomRight') {
        drawLogoAt(w * 0.78, h * 0.86);
      } else {
        drawLogoAt(w / 2, h / 2);
      }
    }

    const blob = await canvasToBlob(canvas, 'image/png', 1);
    return new Uint8Array(await blob.arrayBuffer());
  };

  const handleApply = async () => {
    if (!file) return;
    if (mode === 'text' && !text.trim()) return;
    if (mode === 'image' && !logoUrl) {
      setError(t.watermark.uploadLogo);
      return;
    }

    setError(null);
    setProgress({active: true, value: 15, message: t.processing});

    try {
      const srcBytes = await file.arrayBuffer();
      const pdfDoc = await PDFDocument.load(srcBytes);
      const pages = pdfDoc.getPages();

      // Cache overlay PNG per visual page size for speed
      const cache = new Map<string, Awaited<ReturnType<typeof pdfDoc.embedPng>>>();

      for (let i = 0; i < pages.length; i++) {
        setProgress({
          active: true,
          value: Math.round(((i + 0.5) / pages.length) * 85),
          message: `${t.page} ${i + 1}/${pages.length}`,
        });
        const page = pages[i];
        const rawSize = page.getSize();
        const visual = getVisualPageSize(page);
        const key = `${Math.round(visual.width)}x${Math.round(visual.height)}`;
        let img = cache.get(key);
        if (!img) {
          const pngBytes = await createWatermarkOverlayPng(visual.width, visual.height);
          img = await pdfDoc.embedPng(pngBytes);
          cache.set(key, img);
        }
        const mapped = visualRectToPdfDraw(
          {x: 0, y: 0, width: visual.width, height: visual.height},
          rawSize,
          visual.rotation,
        );
        page.drawImage(img, {
          x: mapped.x,
          y: mapped.y,
          width: mapped.width,
          height: mapped.height,
          rotate: mapped.rotateDeg ? degrees(mapped.rotateDeg) : undefined,
        });
      }

      const outBytes = await pdfDoc.save();
      const blob = new Blob([new Uint8Array(outBytes)], {type: 'application/pdf'});
      const fileName = `${stripExtension(file.name)}_watermarked.pdf`;

      await addRecentFile({
        name: fileName,
        toolId: 'watermark',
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
    setPreviewBg(null);
    setResult(null);
    setError(null);
  };

  return (
    <ToolShell toolId="watermark" error={error} warning={warning}>
      {result ? (
        <ResultCard fileName={result.fileName} blob={result.blob} pageCount={result.pageCount} onReset={resetAll} />
      ) : !file ? (
        <FileDropzone
          accept="application/pdf,.pdf"
          label={t.selectPdf}
          onFilesSelected={(f) => {
            void handleSelectPdf(f);
          }}
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
          {/* Controls */}
          <div className="rounded-2xl border border-[#EDE8FF] dark:border-[#2C2552] bg-white dark:bg-[#1B1636] p-4 space-y-4">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-[#2C2552]">
              <div className="flex items-center gap-2 min-w-0">
                <FileText className="w-4 h-4 text-[#5B3DF5] shrink-0" />
                <span className="text-xs font-bold text-slate-900 dark:text-white truncate">{file.name}</span>
                <span className="text-xs text-slate-500 shrink-0 tabular-nums">({formatBytes(file.size)})</span>
              </div>
              <button
                type="button"
                onClick={resetAll}
                aria-label={t.reset}
                className="min-h-[36px] px-2.5 rounded-lg text-xs text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setMode('text')}
                className={`min-h-[42px] rounded-xl text-xs font-semibold border inline-flex items-center justify-center gap-1.5 ${
                  mode === 'text'
                    ? 'bg-[#5B3DF5] text-white border-[#5B3DF5] shadow-sm shadow-[#5B3DF5]/25'
                    : 'border-[#EDE8FF] dark:border-slate-700 text-slate-700 dark:text-slate-300'
                }`}
              >
                <Type className="w-4 h-4" />
                <span>{t.watermark.modeText}</span>
              </button>
              <button
                type="button"
                onClick={() => setMode('image')}
                className={`min-h-[42px] rounded-xl text-xs font-semibold border inline-flex items-center justify-center gap-1.5 ${
                  mode === 'image'
                    ? 'bg-[#5B3DF5] text-white border-[#5B3DF5] shadow-sm shadow-[#5B3DF5]/25'
                    : 'border-[#EDE8FF] dark:border-slate-700 text-slate-700 dark:text-slate-300'
                }`}
              >
                <ImageIcon className="w-4 h-4" />
                <span>{t.watermark.modeImage}</span>
              </button>
            </div>

            {mode === 'text' ? (
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    {t.watermark.watermarkText}
                  </label>
                  <input
                    type="text"
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
                  />
                </div>
                <div className="flex items-center gap-2">
                  {['#DC2626', '#0F172A', '#1D4ED8', '#047857', '#64748B'].map((c) => (
                    <button
                      key={c}
                      type="button"
                      aria-label={c}
                      onClick={() => setColor(c)}
                      className={`w-7 h-7 rounded-full border-2 ${
                        color === c ? 'border-slate-900 dark:border-white scale-110' : 'border-transparent'
                      }`}
                      style={{backgroundColor: c}}
                    />
                  ))}
                </div>
              </div>
            ) : (
              <div>
                <input
                  ref={logoInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => handleSelectLogo(e.target.files)}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => logoInputRef.current?.click()}
                  className="w-full min-h-[44px] rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  {t.watermark.uploadLogo}
                </button>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="flex justify-between text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                  <span>{t.watermark.opacity}</span>
                  <span>{Math.round(opacity * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0.08}
                  max={0.85}
                  step={0.02}
                  value={opacity}
                  onChange={(e) => setOpacity(Number(e.target.value))}
                  className="w-full accent-[#5B3DF5]"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                  <span>{t.watermark.fontSize}</span>
                  <span>{fontSize}</span>
                </div>
                <input
                  type="range"
                  min={16}
                  max={84}
                  value={fontSize}
                  onChange={(e) => setFontSize(Number(e.target.value))}
                  className="w-full accent-[#5B3DF5]"
                />
              </div>
            </div>

            <div>
              <div className="flex justify-between text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                <span>{t.watermark.rotation}</span>
                <span>{rotation}°</span>
              </div>
              <input
                type="range"
                min={-90}
                max={90}
                value={rotation}
                onChange={(e) => setRotation(Number(e.target.value))}
                className="w-full accent-[#5B3DF5]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
                {t.watermark.position}
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    {id: 'center', label: t.watermark.posCenter},
                    {id: 'tiled', label: t.watermark.posTiled},
                    {id: 'topRight', label: t.watermark.posTopRight},
                    {id: 'bottomRight', label: t.watermark.posBottomRight},
                  ] as {id: WatermarkPos; label: string}[]
                ).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setPosition(p.id)}
                    className={`min-h-[38px] px-2 rounded-xl text-xs font-semibold border ${
                      position === p.id
                        ? 'bg-[#5B3DF5] text-white border-[#5B3DF5] shadow-sm shadow-[#5B3DF5]/25'
                        : 'border-[#EDE8FF] dark:border-slate-700 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            <ProgressOverlay active={progress.active} progress={progress.value} message={progress.message} />

            <button
              type="button"
              disabled={progress.active}
              onClick={() => {
                void handleApply();
              }}
              className="w-full min-h-[48px] rounded-xl bg-[#5B3DF5] text-white text-sm font-bold hover:bg-[#4F32E0] transition"
            >
              {t.watermark.applyWatermark} ({pageCount} {t.pages})
            </button>
          </div>

          {/* Live Preview */}
          <div className="rounded-2xl border border-[#EDE8FF] dark:border-[#2C2552] bg-slate-100 dark:bg-slate-950 p-4 flex flex-col items-center">
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-3">
              {t.preview} ({t.page} 1)
            </p>
            <div className="relative inline-block overflow-hidden rounded-lg shadow-md bg-white max-w-full">
              {previewBg && <img src={previewBg} alt="PDF preview" className="block max-h-[460px] w-auto" />}
              <div className="absolute inset-0 pointer-events-none overflow-hidden">
                {position === 'tiled' ? (
                  <div className="w-full h-full grid grid-cols-2 grid-rows-3 place-items-center">
                    {Array.from({length: 6}).map((_, idx) => (
                      <div key={idx} style={{opacity, transform: `rotate(${rotation}deg)`}}>
                        {mode === 'text' ? (
                          <span className="font-bold whitespace-nowrap" style={{color, fontSize: `${Math.max(10, fontSize * 0.45)}px`}}>
                            {text}
                          </span>
                        ) : (
                          logoUrl && <img src={logoUrl} alt="" className="w-20 object-contain" />
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <div
                    className={`w-full h-full flex p-6 ${
                      position === 'topRight'
                        ? 'items-start justify-end'
                        : position === 'bottomRight'
                          ? 'items-end justify-end'
                          : 'items-center justify-center'
                    }`}
                  >
                    <div style={{opacity, transform: `rotate(${rotation}deg)`}}>
                      {mode === 'text' ? (
                        <span className="font-bold whitespace-nowrap" style={{color, fontSize: `${Math.max(12, fontSize * 0.55)}px`}}>
                          {text}
                        </span>
                      ) : (
                        logoUrl && <img src={logoUrl} alt="" className="w-28 object-contain" />
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </ToolShell>
  );
};
