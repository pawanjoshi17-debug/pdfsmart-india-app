import React, {useEffect, useRef, useState} from 'react';
import {Download, RotateCcw} from 'lucide-react';
import {PDFDocument} from 'pdf-lib';
import {useApp} from '../../context/AppContext';
import {canvasToBlob, downloadBlob, loadImageElement, validateImageFile} from '../../lib/fileUtils';
import {FileDropzone} from '../common/FileDropzone';
import {ToolShell} from '../common/ToolShell';

type PhotoPreset = 'india' | 'pan' | 'stamp' | 'us' | 'custom';
type BgChoice = 'original' | 'white' | 'lightblue' | 'offwhite';
type SheetChoice = '4x6' | 'a4';

const PRESET_DIMS: Record<Exclude<PhotoPreset, 'custom'>, {w: number; h: number}> = {
  india: {w: 35, h: 45},
  pan: {w: 25, h: 35},
  stamp: {w: 20, h: 25},
  us: {w: 51, h: 51},
};

const BG_RGB: Record<Exclude<BgChoice, 'original'>, [number, number, number]> = {
  white: [255, 255, 255],
  lightblue: [219, 234, 254],
  offwhite: [248, 250, 252],
};

/**
 * Flood-fills pixels connected to top/left/right borders whose color stays within tolerance
 * of border sample colors—replaces uniform studio/wall backdrops cleanly without touching the face.
 */
function applyBackdropReplacement(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  targetRgb: [number, number, number],
  tolerance: number,
) {
  const imgData = ctx.getImageData(0, 0, w, h);
  const d = imgData.data;

  // Sample top-left & top-right corner average as backdrop seed
  const samplePoints = [
    [2, 2],
    [w - 3, 2],
    [Math.floor(w / 2), 2],
  ];
  let sr = 0;
  let sg = 0;
  let sb = 0;
  for (const [sx, sy] of samplePoints) {
    const idx = (sy * w + sx) * 4;
    sr += d[idx];
    sg += d[idx + 1];
    sb += d[idx + 2];
  }
  sr /= samplePoints.length;
  sg /= samplePoints.length;
  sb /= samplePoints.length;

  const visited = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  let head = 0;
  let tail = 0;

  const pushIfMatch = (x: number, y: number) => {
    if (x < 0 || x >= w || y < 0 || y >= h) return;
    const pos = y * w + x;
    if (visited[pos]) return;
    const idx = pos * 4;
    const dist = Math.hypot(d[idx] - sr, d[idx + 1] - sg, d[idx + 2] - sb);
    if (dist <= tolerance) {
      visited[pos] = 1;
      queue[tail++] = pos;
    }
  };

  for (let x = 0; x < w; x++) {
    pushIfMatch(x, 0);
  }
  for (let y = 0; y < Math.floor(h * 0.75); y++) {
    pushIfMatch(0, y);
    pushIfMatch(w - 1, y);
  }

  while (head < tail) {
    const pos = queue[head++];
    const idx = pos * 4;
    d[idx] = targetRgb[0];
    d[idx + 1] = targetRgb[1];
    d[idx + 2] = targetRgb[2];
    const x = pos % w;
    const y = (pos - x) / w;
    pushIfMatch(x + 1, y);
    pushIfMatch(x - 1, y);
    pushIfMatch(x, y + 1);
    pushIfMatch(x, y - 1);
  }

  ctx.putImageData(imgData, 0, 0);
}

export const PassportPhotoTool: React.FC = () => {
  const {t, language, addRecentFile} = useApp();
  const [sourceUrl, setSourceUrl] = useState<string | null>(null);
  const [preset, setPreset] = useState<PhotoPreset>('india');
  const [customW, setCustomW] = useState(35);
  const [customH, setCustomH] = useState(45);
  const [bg, setBg] = useState<BgChoice>('original');
  const [tolerance, setTolerance] = useState(42);
  const [zoom, setZoom] = useState(1.1);
  const [offsetX, setOffsetX] = useState(0); // -50..50
  const [offsetY, setOffsetY] = useState(0); // -50..50
  const [sheetSize, setSheetSize] = useState<SheetChoice>('4x6');
  const [copies, setCopies] = useState(8);
  const [cutGuides, setCutGuides] = useState(true);
  const [fitNotice, setFitNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const singleCanvasRef = useRef<HTMLCanvasElement>(null);
  const sheetCanvasRef = useRef<HTMLCanvasElement>(null);

  const widthMm = preset === 'custom' ? Math.max(15, Math.min(100, customW)) : PRESET_DIMS[preset].w;
  const heightMm = preset === 'custom' ? Math.max(15, Math.min(120, customH)) : PRESET_DIMS[preset].h;

  useEffect(() => {
    return () => {
      if (sourceUrl) URL.revokeObjectURL(sourceUrl);
    };
  }, [sourceUrl]);

  const handleSelectPhoto = (files: File[]) => {
    const file = files[0];
    if (!file) return;
    const check = validateImageFile(file);
    if (!check.valid) {
      setError(t[check.errorKey as keyof typeof t] as string);
      return;
    }
    setError(null);
    if (sourceUrl) URL.revokeObjectURL(sourceUrl);
    setSourceUrl(URL.createObjectURL(file));
    setZoom(1.1);
    setOffsetX(0);
    setOffsetY(0);
  };

  // Render single passport photo & print sheet previews live at 300 DPI math (debounced for smooth slider drag)
  useEffect(() => {
    if (!sourceUrl) return;
    let cancelled = false;

    const renderAll = async () => {
      try {
        const img = await loadImageElement(sourceUrl);
        if (cancelled) return;

        // 300 DPI = 11.811 px/mm
        const pxPerMm = 300 / 25.4;
        const singleW = Math.round(widthMm * pxPerMm);
        const singleH = Math.round(heightMm * pxPerMm);

        const sc = singleCanvasRef.current;
        if (!sc) return;
        sc.width = singleW;
        sc.height = singleH;
        const sctx = sc.getContext('2d');
        if (!sctx) return;

        sctx.fillStyle = bg === 'lightblue' ? '#DBEAFE' : bg === 'offwhite' ? '#F8FAFC' : '#FFFFFF';
        sctx.fillRect(0, 0, singleW, singleH);

        const baseScale = Math.max(singleW / img.naturalWidth, singleH / img.naturalHeight);
        const drawW = img.naturalWidth * baseScale * zoom;
        const drawH = img.naturalHeight * baseScale * zoom;
        const dx = (singleW - drawW) / 2 + (offsetX / 100) * singleW;
        const dy = (singleH - drawH) / 2 + (offsetY / 100) * singleH;

        sctx.drawImage(img, dx, dy, drawW, drawH);

        if (bg !== 'original') {
          applyBackdropReplacement(sctx, singleW, singleH, BG_RGB[bg], tolerance);
        }

        // Render printable sheet (4x6 inch = 152.4 x 101.6 mm landscape, or A4 = 210 x 297 mm)
        const sheetWmm = sheetSize === '4x6' ? 152.4 : 210;
        const sheetHmm = sheetSize === '4x6' ? 101.6 : 297;
        const sheetCanvas = sheetCanvasRef.current;
        if (!sheetCanvas) return;
        sheetCanvas.width = Math.round(sheetWmm * pxPerMm);
        sheetCanvas.height = Math.round(sheetHmm * pxPerMm);
        const shctx = sheetCanvas.getContext('2d');
        if (!shctx) return;

        shctx.fillStyle = '#FFFFFF';
        shctx.fillRect(0, 0, sheetCanvas.width, sheetCanvas.height);

        const gapPx = Math.round(3 * pxPerMm);
        const marginPx = Math.round(5 * pxPerMm);
        const cols = Math.max(1, Math.floor((sheetCanvas.width - marginPx * 2 + gapPx) / (singleW + gapPx)));
        const rows = Math.max(1, Math.floor((sheetCanvas.height - marginPx * 2 + gapPx) / (singleH + gapPx)));
        const maxFit = cols * rows;
        const count = Math.min(copies, maxFit);

        if (copies > maxFit) {
          setFitNotice(
            language === 'hi'
              ? `इस शीट (${sheetSize.toUpperCase()}) पर अधिकतम ${maxFit} फ़ोटो फिट होते हैं। ज़्यादा कॉपी के लिए A4 शीट चुनें।`
              : `Up to ${maxFit} photos fit on ${sheetSize.toUpperCase()} paper at this size. Choose A4 sheet for more copies.`,
          );
        } else {
          setFitNotice(null);
        }

        const actualCols = Math.min(cols, count);
        const actualRows = Math.ceil(count / actualCols);
        const gridW = actualCols * singleW + (actualCols - 1) * gapPx;
        const gridH = actualRows * singleH + (actualRows - 1) * gapPx;
        const startX = Math.round((sheetCanvas.width - gridW) / 2);
        const startY = Math.round((sheetCanvas.height - gridH) / 2);

        for (let i = 0; i < count; i++) {
          const r = Math.floor(i / actualCols);
          const c = i % actualCols;
          const x = startX + c * (singleW + gapPx);
          const y = startY + r * (singleH + gapPx);
          shctx.drawImage(sc, x, y, singleW, singleH);

          if (cutGuides) {
            shctx.strokeStyle = '#94A3B8';
            shctx.lineWidth = 2;
            shctx.strokeRect(x, y, singleW, singleH);
          }
        }
      } catch {
        if (!cancelled) setError(t.errInvalidImage);
      }
    };

    const timer = window.setTimeout(() => {
      void renderAll();
    }, bg !== 'original' ? 120 : 16);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [sourceUrl, widthMm, heightMm, bg, tolerance, zoom, offsetX, offsetY, sheetSize, copies, cutGuides, language, t.errInvalidImage]);

  const handleDownloadPdfSheet = async () => {
    const sheetCanvas = sheetCanvasRef.current;
    if (!sheetCanvas) return;
    setBusy(true);
    try {
      const jpgBlob = await canvasToBlob(sheetCanvas, 'image/jpeg', 0.95);
      const jpgBytes = new Uint8Array(await jpgBlob.arrayBuffer());
      const pdfDoc = await PDFDocument.create();
      const pageW = sheetSize === '4x6' ? 432 : 595.28; // 6 in = 432 pt, A4 = 595.28 pt
      const pageH = sheetSize === '4x6' ? 288 : 841.89; // 4 in = 288 pt
      const page = pdfDoc.addPage([pageW, pageH]);
      const img = await pdfDoc.embedJpg(jpgBytes);
      page.drawImage(img, {x: 0, y: 0, width: pageW, height: pageH});
      const outBytes = await pdfDoc.save();
      const blob = new Blob([new Uint8Array(outBytes)], {type: 'application/pdf'});
      const fileName = `PDFSmart_Passport_${widthMm}x${heightMm}mm_${sheetSize}.pdf`;
      downloadBlob(blob, fileName);
      await addRecentFile({
        name: fileName,
        toolId: 'passport-photo',
        mimeType: 'application/pdf',
        size: blob.size,
        pageCount: 1,
        blob,
      });
    } catch {
      setError(t.errGeneric);
    } finally {
      setBusy(false);
    }
  };

  const handleDownloadJpg = async (kind: 'sheet' | 'single') => {
    const canvas = kind === 'sheet' ? sheetCanvasRef.current : singleCanvasRef.current;
    if (!canvas) return;
    setBusy(true);
    setError(null);
    try {
      const blob = await canvasToBlob(canvas, 'image/jpeg', 0.95);
      const fileName =
        kind === 'sheet'
          ? `PDFSmart_PassportSheet_${sheetSize}.jpg`
          : `PDFSmart_Passport_${widthMm}x${heightMm}mm.jpg`;
      downloadBlob(blob, fileName);
      await addRecentFile({
        name: fileName,
        toolId: 'passport-photo',
        mimeType: 'image/jpeg',
        size: blob.size,
        blob,
      });
    } catch {
      setError(t.errGeneric);
    } finally {
      setBusy(false);
    }
  };

  return (
    <ToolShell toolId="passport-photo" error={error}>
      {!sourceUrl ? (
        <FileDropzone
          accept="image/jpeg,image/png,image/webp"
          allowCamera
          label={t.passport.selectPhoto}
          onFilesSelected={handleSelectPhoto}
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Controls */}
          <div className="lg:col-span-5 rounded-2xl border border-[#EDE8FF] dark:border-[#2C2552] bg-white dark:bg-[#1B1636] p-4 space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-900 dark:text-white tabular-nums">
                {widthMm} × {heightMm} mm · 300 DPI
              </span>
              <button
                type="button"
                onClick={() => {
                  if (sourceUrl) URL.revokeObjectURL(sourceUrl);
                  setSourceUrl(null);
                }}
                className="min-h-[38px] px-2.5 rounded-lg text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{t.reset}</span>
              </button>
            </div>

            <div className="space-y-1.5">
              <select
                value={preset}
                onChange={(e) => setPreset(e.target.value as PhotoPreset)}
                className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-semibold text-slate-900 dark:text-white"
              >
                <option value="india">{t.passport.presetIndiaPassport}</option>
                <option value="pan">{t.passport.presetPanCard}</option>
                <option value="stamp">{t.passport.presetAadhaarStamp}</option>
                <option value="us">{t.passport.presetUsPassport}</option>
                <option value="custom">{t.passport.presetCustom}</option>
              </select>

              {preset === 'custom' && (
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <div>
                    <label className="block text-[11px] text-slate-500">{t.passport.widthMm}</label>
                    <input
                      type="number"
                      min={15}
                      max={100}
                      value={customW}
                      onChange={(e) => setCustomW(Number(e.target.value) || 35)}
                      className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-500">{t.passport.heightMm}</label>
                    <input
                      type="number"
                      min={15}
                      max={120}
                      value={customH}
                      onChange={(e) => setCustomH(Number(e.target.value) || 45)}
                      className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs tabular-nums"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Background Backdrop */}
            <div className="space-y-2">
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
                {t.passport.backgroundLabel}
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                {(
                  [
                    {id: 'original', label: t.passport.bgOriginal},
                    {id: 'white', label: t.passport.bgWhite},
                    {id: 'lightblue', label: t.passport.bgLightBlue},
                    {id: 'offwhite', label: t.passport.bgOffWhite},
                  ] as {id: BgChoice; label: string}[]
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setBg(opt.id)}
                    className={`min-h-[38px] px-2 rounded-xl text-[11px] font-semibold border ${
                      bg === opt.id
                        ? 'bg-[#5B3DF5] text-white border-[#5B3DF5] shadow-sm shadow-[#5B3DF5]/25'
                        : 'border-[#EDE8FF] dark:border-slate-700 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              {bg !== 'original' && (
                <div className="pt-1">
                  <div className="flex justify-between text-[11px] text-slate-500 tabular-nums">
                    <span>{t.passport.bgTolerance}</span>
                    <span>{tolerance}</span>
                  </div>
                  <input
                    type="range"
                    min={12}
                    max={95}
                    value={tolerance}
                    onChange={(e) => setTolerance(Number(e.target.value))}
                    className="w-full accent-[#5B3DF5]"
                  />
                </div>
              )}
            </div>

            {/* Framing Sliders */}
            <div className="space-y-2.5 pt-2 border-t border-slate-100 dark:border-[#2C2552]">
              <div>
                <div className="flex justify-between text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                  <span>{t.passport.zoom}</span>
                  <span>{Math.round(zoom * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0.8}
                  max={2.4}
                  step={0.05}
                  value={zoom}
                  onChange={(e) => setZoom(Number(e.target.value))}
                  className="w-full accent-[#5B3DF5]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <span className="block text-[11px] text-slate-500">{language === 'hi' ? 'क्षैतिज (X)' : 'Horizontal'}</span>
                  <input
                    type="range"
                    min={-40}
                    max={40}
                    value={offsetX}
                    onChange={(e) => setOffsetX(Number(e.target.value))}
                    className="w-full accent-[#5B3DF5]"
                  />
                </div>
                <div>
                  <span className="block text-[11px] text-slate-500">{language === 'hi' ? 'लंबवत (Y)' : 'Vertical'}</span>
                  <input
                    type="range"
                    min={-40}
                    max={40}
                    value={offsetY}
                    onChange={(e) => setOffsetY(Number(e.target.value))}
                    className="w-full accent-[#5B3DF5]"
                  />
                </div>
              </div>
            </div>

            {/* Print Sheet Options */}
            <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-[#2C2552]">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">{t.passport.sheetSize}</label>
                  <div className="grid grid-cols-2 gap-1">
                    {(
                      [
                        {id: '4x6', label: '4×6"'},
                        {id: 'a4', label: 'A4'},
                      ] as {id: SheetChoice; label: string}[]
                    ).map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => setSheetSize(s.id)}
                        className={`min-h-[38px] rounded-lg text-xs font-semibold border ${
                          sheetSize === s.id
                            ? 'bg-[#5B3DF5] text-white border-[#5B3DF5] shadow-sm shadow-[#5B3DF5]/25'
                            : 'border-[#EDE8FF] dark:border-slate-700'
                        }`}
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">{t.passport.copies}</label>
                  <select
                    value={copies}
                    onChange={(e) => setCopies(Number(e.target.value))}
                    className="w-full min-h-[38px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-semibold tabular-nums"
                  >
                    {[4, 6, 8, 12, 16, 24].map((n) => (
                      <option key={n} value={n}>
                        {n}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {fitNotice && (
                <p className="text-xs text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/60 rounded-xl px-3 py-2">
                  {fitNotice}
                </p>
              )}

              <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={cutGuides}
                  onChange={(e) => setCutGuides(e.target.checked)}
                  className="w-4 h-4 accent-[#5B3DF5] rounded"
                />
                <span>{t.passport.cutGuides}</span>
              </label>
            </div>

            <div className="space-y-2 pt-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  void handleDownloadPdfSheet();
                }}
                className="w-full min-h-[46px] rounded-xl bg-[#5B3DF5] text-white text-sm font-bold hover:bg-[#4F32E0] inline-flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <Download className="w-4 h-4" />
                <span>{t.passport.downloadPdfSheet}</span>
              </button>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    void handleDownloadJpg('sheet');
                  }}
                  className="min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 disabled:opacity-50"
                >
                  {t.passport.downloadJpgSheet}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    void handleDownloadJpg('single');
                  }}
                  className="min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 disabled:opacity-50"
                >
                  {t.passport.downloadSinglePhoto}
                </button>
              </div>
            </div>
          </div>

          {/* Previews */}
          <div className="lg:col-span-7 space-y-4">
            <div className="rounded-2xl border border-[#EDE8FF] dark:border-[#2C2552] bg-slate-100 dark:bg-slate-950 p-4 flex flex-col items-center">
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">
                {t.preview} ({widthMm}×{heightMm} mm)
              </p>
              <canvas
                ref={singleCanvasRef}
                className="max-h-[210px] w-auto rounded-lg shadow-sm border border-slate-300 bg-white"
              />
            </div>

            <div className="rounded-2xl border border-[#EDE8FF] dark:border-[#2C2552] bg-slate-100 dark:bg-slate-950 p-4 flex flex-col items-center">
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">
                {t.passport.sheetSize}: {sheetSize.toUpperCase()}
              </p>
              <canvas
                ref={sheetCanvasRef}
                className="max-h-[340px] max-w-full w-auto h-auto rounded-lg shadow-md border border-slate-300 bg-white"
              />
            </div>
          </div>
        </div>
      )}
    </ToolShell>
  );
};
