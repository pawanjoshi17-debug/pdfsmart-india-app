import React, {useEffect, useRef, useState} from 'react';
import {ArrowLeftRight, Camera, CreditCard, RotateCcw, RotateCw, Upload} from 'lucide-react';
import {PDFDocument} from 'pdf-lib';
import {useApp} from '../../context/AppContext';
import {canvasToBlob, loadImageElement, validateImageFile} from '../../lib/fileUtils';
import {ProgressOverlay} from '../common/ProgressOverlay';
import {ResultCard} from '../common/ResultCard';
import {ToolShell} from '../common/ToolShell';

type CardPreset = 'cr80' | 'large';
type LayoutMode = 'vertical' | 'horizontal';
type FilterMode = 'color' | 'grayscale' | 'bw';

interface CardSlot {
  file: File;
  url: string;
  rotation: number;
}

const A4_W_MM = 210;
const A4_H_MM = 297;
const MM_TO_PT = 72 / 25.4;

const CARD_DIMS_MM: Record<CardPreset, {w: number; h: number}> = {
  cr80: {w: 85.6, h: 53.98}, // Standard Aadhaar / PAN / DL / Voter ID
  large: {w: 112, h: 70.6},
};

function drawFilteredImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  rotation: number,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
  filter: FilterMode,
): void {
  const temp = document.createElement('canvas');
  const tw = Math.max(1, Math.round(dw));
  const th = Math.max(1, Math.round(dh));
  temp.width = tw;
  temp.height = th;
  const tctx = temp.getContext('2d');
  if (!tctx) return;

  tctx.fillStyle = '#FFFFFF';
  tctx.fillRect(0, 0, tw, th);

  const isRotated = rotation % 180 !== 0;
  const srcW = isRotated ? img.naturalHeight : img.naturalWidth;
  const srcH = isRotated ? img.naturalWidth : img.naturalHeight;
  const fit = Math.min(tw / Math.max(1, srcW), th / Math.max(1, srcH));
  const rw = img.naturalWidth * fit;
  const rh = img.naturalHeight * fit;

  tctx.save();
  tctx.translate(tw / 2, th / 2);
  tctx.rotate((rotation * Math.PI) / 180);
  tctx.drawImage(img, -rw / 2, -rh / 2, rw, rh);
  tctx.restore();

  if (filter !== 'color') {
    const imageData = tctx.getImageData(0, 0, tw, th);
    const data = imageData.data;
    for (let i = 0; i < data.length; i += 4) {
      const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      if (filter === 'grayscale') {
        const contrasted = Math.min(255, Math.max(0, (lum - 128) * 1.15 + 132));
        data[i] = contrasted;
        data[i + 1] = contrasted;
        data[i + 2] = contrasted;
      } else {
        const bw = lum > 142 ? 255 : Math.max(0, lum * 0.45);
        data[i] = bw;
        data[i + 1] = bw;
        data[i + 2] = bw;
      }
    }
    tctx.putImageData(imageData, 0, 0);
  }

  ctx.drawImage(temp, dx, dy, dw, dh);
  temp.width = 0;
  temp.height = 0;
}

export const IdCardTool: React.FC = () => {
  const {t, language, addRecentFile} = useApp();
  const [front, setFront] = useState<CardSlot | null>(null);
  const [back, setBack] = useState<CardSlot | null>(null);
  const [preset, setPreset] = useState<CardPreset>('cr80');
  const [layout, setLayout] = useState<LayoutMode>('vertical');
  const [filter, setFilter] = useState<FilterMode>('color');
  const [cutBorder, setCutBorder] = useState(true);
  const [showLabels, setShowLabels] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState({active: false, value: 0, message: ''});
  const [result, setResult] = useState<{blob: Blob; fileName: string} | null>(null);

  const previewCanvasRef = useRef<HTMLCanvasElement>(null);
  const frontInputRef = useRef<HTMLInputElement>(null);
  const backInputRef = useRef<HTMLInputElement>(null);
  const frontCamRef = useRef<HTMLInputElement>(null);
  const backCamRef = useRef<HTMLInputElement>(null);
  const urlsRef = useRef<string[]>([]);

  useEffect(() => {
    const next: string[] = [];
    if (front) next.push(front.url);
    if (back) next.push(back.url);
    urlsRef.current = next;
  }, [front, back]);

  useEffect(() => {
    return () => {
      urlsRef.current.forEach((u) => URL.revokeObjectURL(u));
    };
  }, []);

  const handleSelect = (side: 'front' | 'back', files: FileList | null) => {
    const selected = files?.[0];
    if (!selected) return;
    setError(null);
    setResult(null);

    const check = validateImageFile(selected);
    if (!check.valid) {
      setError(t[check.errorKey as keyof typeof t] as string);
      return;
    }

    const url = URL.createObjectURL(selected);
    if (side === 'front') {
      if (front) URL.revokeObjectURL(front.url);
      setFront({file: selected, url, rotation: 0});
    } else {
      if (back) URL.revokeObjectURL(back.url);
      setBack({file: selected, url, rotation: 0});
    }
  };

  const renderSheetToCanvas = async (
    canvas: HTMLCanvasElement,
    pxPerMm: number,
  ): Promise<void> => {
    const sheetW = Math.round(A4_W_MM * pxPerMm);
    const sheetH = Math.round(A4_H_MM * pxPerMm);
    canvas.width = sheetW;
    canvas.height = sheetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, sheetW, sheetH);

    // For horizontal layout, automatically cap card width so both cards fit comfortably inside A4 margins
    const dims = CARD_DIMS_MM[preset];
    const maxHorizW = (A4_W_MM - 24) / 2;
    const effectiveScale = layout === 'horizontal' && dims.w > maxHorizW ? maxHorizW / dims.w : 1;
    const cardW = dims.w * effectiveScale * pxPerMm;
    const cardH = dims.h * effectiveScale * pxPerMm;
    const gap = 14 * pxPerMm;
    const labelOffset = showLabels ? 6 * pxPerMm : 0;

    const slots: {slot: CardSlot | null; label: string; x: number; y: number}[] = [];

    if (layout === 'vertical') {
      const totalH = cardH * 2 + gap + labelOffset * 2;
      const startX = (sheetW - cardW) / 2;
      const startY = Math.max(18 * pxPerMm, (sheetH - totalH) * 0.28);
      slots.push({
        slot: front,
        label: language === 'hi' ? 'आगे (Front)' : 'FRONT',
        x: startX,
        y: startY + labelOffset,
      });
      slots.push({
        slot: back,
        label: language === 'hi' ? 'पीछे (Back)' : 'BACK',
        x: startX,
        y: startY + labelOffset * 2 + cardH + gap,
      });
    } else {
      const totalW = cardW * 2 + gap;
      const startX = (sheetW - totalW) / 2;
      const startY = 30 * pxPerMm + labelOffset;
      slots.push({
        slot: front,
        label: language === 'hi' ? 'आगे (Front)' : 'FRONT',
        x: startX,
        y: startY,
      });
      slots.push({
        slot: back,
        label: language === 'hi' ? 'पीछे (Back)' : 'BACK',
        x: startX + cardW + gap,
        y: startY,
      });
    }

    for (const entry of slots) {
      if (showLabels) {
        ctx.fillStyle = '#5B3DF5';
        ctx.font = `700 ${Math.max(10, Math.round(3.4 * pxPerMm))}px "Inter", "Noto Sans Devanagari", sans-serif`;
        ctx.fillText(entry.label, entry.x, entry.y - 2 * pxPerMm);
      }

      if (entry.slot) {
        const img = await loadImageElement(entry.slot.url);
        drawFilteredImage(ctx, img, entry.slot.rotation, entry.x, entry.y, cardW, cardH, filter);
      } else {
        ctx.fillStyle = '#F8F6FF';
        ctx.fillRect(entry.x, entry.y, cardW, cardH);
        ctx.fillStyle = '#8A82A8';
        ctx.font = `600 ${Math.max(10, Math.round(3.5 * pxPerMm))}px "Inter", "Noto Sans Devanagari", sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillText(
          language === 'hi' ? 'फोटो चुनें' : 'Add Photo',
          entry.x + cardW / 2,
          entry.y + cardH / 2 + 1.2 * pxPerMm,
        );
        ctx.textAlign = 'left';
      }

      if (cutBorder) {
        ctx.save();
        ctx.strokeStyle = '#64748B';
        ctx.lineWidth = Math.max(1, 0.35 * pxPerMm);
        ctx.setLineDash([2.2 * pxPerMm, 1.8 * pxPerMm]);
        ctx.strokeRect(entry.x, entry.y, cardW, cardH);
        ctx.restore();
      }
    }
  };

  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    let active = true;
    const timer = window.setTimeout(() => {
      if (!active) return;
      void renderSheetToCanvas(canvas, 3.2);
    }, 30);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [front, back, preset, layout, filter, cutBorder, showLabels, language]);

  const handleExportPdf = async () => {
    if (!front && !back) {
      setError(
        language === 'hi'
          ? 'कृपया कम से कम एक ID कार्ड की फोटो (आगे या पीछे) जोड़ें।'
          : 'Please add at least one ID card photo (Front or Back).',
      );
      return;
    }

    setError(null);
    setProgress({active: true, value: 25, message: t.processing});

    try {
      const hiResCanvas = document.createElement('canvas');
      // ~200 DPI (7.87 px/mm) delivers sharp printable output while keeping PDF size modest on mobile
      await renderSheetToCanvas(hiResCanvas, 7.87);
      setProgress({active: true, value: 65, message: t.processing});

      const jpgBlob = await canvasToBlob(hiResCanvas, 'image/jpeg', 0.92);
      const jpgBytes = new Uint8Array(await jpgBlob.arrayBuffer());
      hiResCanvas.width = 0;
      hiResCanvas.height = 0;

      const pdfDoc = await PDFDocument.create();
      const page = pdfDoc.addPage([A4_W_MM * MM_TO_PT, A4_H_MM * MM_TO_PT]);
      const embedded = await pdfDoc.embedJpg(jpgBytes);
      page.drawImage(embedded, {
        x: 0,
        y: 0,
        width: A4_W_MM * MM_TO_PT,
        height: A4_H_MM * MM_TO_PT,
      });

      const pdfBytes = await pdfDoc.save();
      const blob = new Blob([new Uint8Array(pdfBytes)], {type: 'application/pdf'});
      const fileName = `PDFSmart_ID_Card_A4_${new Date().toISOString().slice(0, 10)}.pdf`;

      await addRecentFile({
        name: fileName,
        toolId: 'id-card',
        mimeType: 'application/pdf',
        size: blob.size,
        pageCount: 1,
        blob,
      });

      setResult({blob, fileName});
    } catch {
      setError(t.errGeneric);
    } finally {
      setProgress({active: false, value: 0, message: ''});
    }
  };

  const handleSwap = () => {
    setFront(back);
    setBack(front);
    setResult(null);
  };

  const resetAll = () => {
    if (front) URL.revokeObjectURL(front.url);
    if (back) URL.revokeObjectURL(back.url);
    setFront(null);
    setBack(null);
    setResult(null);
    setError(null);
  };

  const renderSlotCard = (side: 'front' | 'back', slot: CardSlot | null) => {
    const label =
      side === 'front'
        ? language === 'hi'
          ? 'आगे का हिस्सा (Front)'
          : 'Front Side'
        : language === 'hi'
          ? 'पीछे का हिस्सा (Back)'
          : 'Back Side';
    const fileRef = side === 'front' ? frontInputRef : backInputRef;
    const camRef = side === 'front' ? frontCamRef : backCamRef;

    return (
      <div className="rounded-2xl border border-[#EDE8FF] dark:border-[#2C2552] bg-white dark:bg-[#1B1636] p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm font-bold text-[#17132B] dark:text-white inline-flex items-center gap-1.5">
            <CreditCard className="w-4 h-4 text-[#5B3DF5] dark:text-[#A78BFA]" />
            <span>{label}</span>
          </p>
          {slot && (
            <button
              type="button"
              onClick={() => {
                const updated = {...slot, rotation: (slot.rotation + 90) % 360};
                if (side === 'front') setFront(updated);
                else setBack(updated);
                setResult(null);
              }}
              aria-label={language === 'hi' ? '90° घुमाएँ' : 'Rotate 90°'}
              className="min-h-[34px] px-2.5 rounded-full bg-[#EFEAFF] dark:bg-[#28204F] text-[#5B3DF5] dark:text-[#DDD6FE] text-xs font-bold inline-flex items-center gap-1"
            >
              <RotateCw className="w-3.5 h-3.5" />
              <span>90°</span>
            </button>
          )}
        </div>

        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          onChange={(e) => {
            handleSelect(side, e.target.files);
            e.target.value = '';
          }}
          className="hidden"
        />
        <input
          ref={camRef}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={(e) => {
            handleSelect(side, e.target.files);
            e.target.value = '';
          }}
          className="hidden"
        />

        {slot ? (
          <div className="rounded-xl bg-[#F8F6FF] dark:bg-[#120E24] p-2 flex items-center justify-center h-32 overflow-hidden">
            <img
              src={slot.url}
              alt={label}
              style={{transform: `rotate(${slot.rotation}deg)`}}
              className="max-h-full max-w-full object-contain transition-transform"
            />
          </div>
        ) : (
          <div className="rounded-xl border border-dashed border-[#D8CEFF] dark:border-[#3A3066] bg-[#F8F6FF] dark:bg-[#120E24] h-32 flex items-center justify-center text-xs text-[#6B638C] dark:text-[#A69DC9]">
            {language === 'hi' ? 'आधार / पैन / डीएल / वोटर ID की फोटो' : 'Aadhaar / PAN / DL / Voter ID photo'}
          </div>
        )}

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => camRef.current?.click()}
            className="min-h-[40px] px-3 rounded-xl bg-[#5B3DF5] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
          >
            <Camera className="w-3.5 h-3.5" />
            <span>{language === 'hi' ? 'कैमरा' : 'Camera'}</span>
          </button>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="min-h-[40px] px-3 rounded-xl border border-[#E6E0FA] dark:border-[#352C63] bg-white dark:bg-[#120E24] text-[#4C4370] dark:text-[#DDD6FE] text-xs font-bold inline-flex items-center justify-center gap-1.5"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>{language === 'hi' ? 'गैलरी' : 'Gallery'}</span>
          </button>
        </div>
      </div>
    );
  };

  return (
    <ToolShell toolId="id-card" error={error}>
      <ProgressOverlay active={progress.active} progress={progress.value} message={progress.message} />

      {result ? (
        <ResultCard
          fileName={result.fileName}
          blob={result.blob}
          pageCount={1}
          onReset={resetAll}
        />
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {renderSlotCard('front', front)}
            {renderSlotCard('back', back)}
          </div>

          {(front || back) && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleSwap}
                className="min-h-[38px] px-3.5 rounded-full border border-[#E6E0FA] dark:border-[#352C63] bg-white dark:bg-[#1B1636] text-xs font-bold text-[#5B3DF5] dark:text-[#C4B5FD] inline-flex items-center gap-1.5"
              >
                <ArrowLeftRight className="w-3.5 h-3.5" />
                <span>{language === 'hi' ? 'आगे ↔ पीछे बदलें' : 'Swap Front ↔ Back'}</span>
              </button>
              <button
                type="button"
                onClick={resetAll}
                className="min-h-[38px] px-3.5 rounded-full border border-[#E6E0FA] dark:border-[#352C63] bg-white dark:bg-[#1B1636] text-xs font-semibold text-[#6B638C] dark:text-[#A69DC9] inline-flex items-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{t.reset}</span>
              </button>
            </div>
          )}

          {/* Controls */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            <div className="lg:col-span-5 rounded-2xl border border-[#EDE8FF] dark:border-[#2C2552] bg-white dark:bg-[#1B1636] p-4 space-y-4">
              <div className="space-y-1.5">
                <p className="text-xs font-bold text-[#544B7A] dark:text-[#C4B5FD]">
                  {language === 'hi' ? 'कार्ड साइज़' : 'Card Size'}
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      {
                        id: 'cr80',
                        label: language === 'hi' ? 'असली साइज़ (85×54mm)' : 'Actual (85×54 mm)',
                      },
                      {
                        id: 'large',
                        label: language === 'hi' ? 'बड़ा (112×71mm)' : 'Large (112×71 mm)',
                      },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setPreset(opt.id)}
                      className={`min-h-[40px] px-2.5 rounded-xl text-xs font-bold border transition ${
                        preset === opt.id
                          ? 'bg-[#5B3DF5] text-white border-[#5B3DF5]'
                          : 'bg-[#F8F6FF] dark:bg-[#120E24] text-[#4C4370] dark:text-[#DDD6FE] border-[#E6E0FA] dark:border-[#352C63]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <p className="text-xs font-bold text-[#544B7A] dark:text-[#C4B5FD]">
                  {language === 'hi' ? 'A4 लेआउट' : 'A4 Layout'}
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      {id: 'vertical', label: language === 'hi' ? 'ऊपर - नीचे' : 'Top & Bottom'},
                      {id: 'horizontal', label: language === 'hi' ? 'बाएँ - दाएँ' : 'Side by Side'},
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setLayout(opt.id)}
                      className={`min-h-[40px] px-2.5 rounded-xl text-xs font-bold border transition ${
                        layout === opt.id
                          ? 'bg-[#5B3DF5] text-white border-[#5B3DF5]'
                          : 'bg-[#F8F6FF] dark:bg-[#120E24] text-[#4C4370] dark:text-[#DDD6FE] border-[#E6E0FA] dark:border-[#352C63]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <p className="text-xs font-bold text-[#544B7A] dark:text-[#C4B5FD]">
                  {language === 'hi' ? 'प्रिंट फ़िल्टर' : 'Print Filter'}
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      {id: 'color', label: language === 'hi' ? 'रंगीन' : 'Color'},
                      {id: 'grayscale', label: language === 'hi' ? 'ग्रेस्केल' : 'Gray'},
                      {id: 'bw', label: language === 'hi' ? 'फ़ोटोकॉपी' : 'B&W'},
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setFilter(opt.id)}
                      className={`min-h-[40px] px-2 rounded-xl text-xs font-bold border transition ${
                        filter === opt.id
                          ? 'bg-[#5B3DF5] text-white border-[#5B3DF5]'
                          : 'bg-[#F8F6FF] dark:bg-[#120E24] text-[#4C4370] dark:text-[#DDD6FE] border-[#E6E0FA] dark:border-[#352C63]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2 pt-1">
                <label className="flex items-center gap-2.5 text-xs font-semibold text-[#4C4370] dark:text-[#DDD6FE] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={cutBorder}
                    onChange={(e) => setCutBorder(e.target.checked)}
                    className="w-4 h-4 rounded accent-[#5B3DF5]"
                  />
                  <span>{language === 'hi' ? 'कटिंग बॉर्डर दिखाएँ (dashed line)' : 'Show dashed cut border'}</span>
                </label>
                <label className="flex items-center gap-2.5 text-xs font-semibold text-[#4C4370] dark:text-[#DDD6FE] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showLabels}
                    onChange={(e) => setShowLabels(e.target.checked)}
                    className="w-4 h-4 rounded accent-[#5B3DF5]"
                  />
                  <span>{language === 'hi' ? 'आगे / पीछे लेबल जोड़ें' : 'Include Front / Back labels'}</span>
                </label>
              </div>

              <button
                type="button"
                disabled={(!front && !back) || progress.active}
                onClick={() => {
                  void handleExportPdf();
                }}
                className="w-full min-h-[48px] px-5 rounded-xl bg-[#5B3DF5] hover:bg-[#4F32E0] text-white text-sm font-bold shadow-md shadow-[#5B3DF5]/25 disabled:opacity-40 transition"
              >
                {language === 'hi' ? 'A4 ID कार्ड PDF बनाएँ' : 'Create A4 ID Card PDF'}
              </button>
            </div>

            <div className="lg:col-span-7 rounded-2xl border border-[#EDE8FF] dark:border-[#2C2552] bg-[#F8F6FF] dark:bg-[#120E24] p-4 space-y-2">
              <p className="text-xs font-bold text-[#544B7A] dark:text-[#C4B5FD]">
                {language === 'hi' ? 'लाइव A4 प्रीव्यू' : 'Live A4 Preview'}
              </p>
              <div className="flex justify-center">
                <canvas
                  ref={previewCanvasRef}
                  className="w-full max-w-[340px] rounded-xl bg-white shadow-md border border-[#E6E0FA] dark:border-[#352C63]"
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </ToolShell>
  );
};
