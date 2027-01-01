import React, {useEffect, useRef, useState} from 'react';
import {Camera, Check, Plus, RotateCw, Scan, Trash2, Upload, VideoOff} from 'lucide-react';
import {PDFDocument} from 'pdf-lib';
import {useApp} from '../../context/AppContext';
import {canvasToBlob, loadImageElement, validateImageFile} from '../../lib/fileUtils';
import {ProgressOverlay} from '../common/ProgressOverlay';
import {ResultCard} from '../common/ResultCard';
import {ToolShell} from '../common/ToolShell';

type FilterMode = 'original' | 'color' | 'grayscale' | 'bw';

interface Point {
  x: number; // normalized 0..1
  y: number; // normalized 0..1
}

interface ScannedPage {
  id: string;
  dataUrl: string;
  blob: Blob;
}

/**
 * Computes projective 3x3 homography matrix mapping unit square [0..1]^2 -> quad [tl, tr, br, bl]
 * so we can inverse-sample every output pixel cleanly without distortion.
 */
function computeSquareToQuadHomography(tl: Point, tr: Point, br: Point, bl: Point): number[] {
  const dx1 = tr.x - br.x;
  const dx2 = bl.x - br.x;
  const dx3 = tl.x - tr.x + br.x - bl.x;
  const dy1 = tr.y - br.y;
  const dy2 = bl.y - br.y;
  const dy3 = tl.y - tr.y + br.y - bl.y;

  const det = dx1 * dy2 - dx2 * dy1 || 1e-9;
  const g = (dx3 * dy2 - dx2 * dy3) / det;
  const h = (dx1 * dy3 - dx3 * dy1) / det;

  const a = tr.x - tl.x + g * tr.x;
  const b = bl.x - tl.x + h * bl.x;
  const c = tl.x;
  const d = tr.y - tl.y + g * tr.y;
  const e = bl.y - tl.y + h * bl.y;
  const f = tl.y;

  return [a, b, c, d, e, f, g, h, 1];
}

/**
 * Simple automatic document edge detection using luminance + gradient bounding box on downscaled image.
 */
function detectDocumentCorners(img: HTMLImageElement): [Point, Point, Point, Point] {
  const w = 160;
  const h = Math.max(80, Math.round((img.naturalHeight / img.naturalWidth) * w));
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) {
    return [
      {x: 0.08, y: 0.08},
      {x: 0.92, y: 0.08},
      {x: 0.92, y: 0.92},
      {x: 0.08, y: 0.92},
    ];
  }
  ctx.drawImage(img, 0, 0, w, h);
  const data = ctx.getImageData(0, 0, w, h).data;
  const gray = new Float32Array(w * h);
  let mean = 0;
  for (let i = 0; i < w * h; i++) {
    const lum = 0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2];
    gray[i] = lum;
    mean += lum;
  }
  mean /= w * h;

  // Threshold slightly above average brightness to isolate bright paper against darker background
  const thresh = Math.min(220, Math.max(115, mean + 12));
  let minX = w;
  let maxX = 0;
  let minY = h;
  let maxY = 0;
  let hits = 0;

  for (let y = 4; y < h - 4; y++) {
    for (let x = 4; x < w - 4; x++) {
      const idx = y * w + x;
      const gx = Math.abs(gray[idx + 1] - gray[idx - 1]);
      const gy = Math.abs(gray[idx + w] - gray[idx - w]);
      if (gray[idx] > thresh || gx + gy > 48) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
        hits++;
      }
    }
  }

  if (hits < w * h * 0.08 || maxX - minX < w * 0.3 || maxY - minY < h * 0.3) {
    return [
      {x: 0.08, y: 0.08},
      {x: 0.92, y: 0.08},
      {x: 0.92, y: 0.92},
      {x: 0.08, y: 0.92},
    ];
  }

  const l = Math.max(0.02, minX / w);
  const r = Math.min(0.98, maxX / w);
  const top = Math.max(0.02, minY / h);
  const b = Math.min(0.98, maxY / h);

  return [
    {x: l, y: top},
    {x: r, y: top},
    {x: r, y: b},
    {x: l, y: b},
  ];
}

export const DocumentScannerTool: React.FC = () => {
  const {t, addRecentFile} = useApp();
  const [cameraActive, setCameraActive] = useState(false);
  const [sourceUrl, setSourceUrl] = useState<string | null>(null);
  const [corners, setCorners] = useState<[Point, Point, Point, Point]>([
    {x: 0.08, y: 0.08},
    {x: 0.92, y: 0.08},
    {x: 0.92, y: 0.92},
    {x: 0.08, y: 0.92},
  ]);
  const [draggingCorner, setDraggingCorner] = useState<number | null>(null);
  const [rotation, setRotation] = useState(0);
  const [filter, setFilter] = useState<FilterMode>('color');
  const [processedPreview, setProcessedPreview] = useState<{dataUrl: string; blob: Blob} | null>(null);
  const [scannedPages, setScannedPages] = useState<ScannedPage[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState({active: false, value: 0, message: ''});
  const [result, setResult] = useState<{blob: Blob; fileName: string; pageCount: number} | null>(null);

  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraFallbackRef = useRef<HTMLInputElement>(null);
  const sourceUrlRef = useRef<string | null>(null);

  useEffect(() => {
    sourceUrlRef.current = sourceUrl;
  }, [sourceUrl]);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    return () => {
      stopCamera();
      if (sourceUrlRef.current) URL.revokeObjectURL(sourceUrlRef.current);
    };
  }, []);

  const startCamera = async () => {
    setError(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      cameraFallbackRef.current?.click();
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {facingMode: {ideal: 'environment'}, width: {ideal: 1920}, height: {ideal: 1080}},
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      window.setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play();
        }
      }, 50);
    } catch {
      setError(t.scanner.cameraDenied);
    }
  };

  const captureFromVideo = async () => {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0) return;
    const c = document.createElement('canvas');
    c.width = video.videoWidth;
    c.height = video.videoHeight;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0);
    const blob = await canvasToBlob(c, 'image/jpeg', 0.92);
    stopCamera();
    await loadSourceBlob(blob);
  };

  const loadSourceBlob = async (blob: Blob) => {
    if (sourceUrl) URL.revokeObjectURL(sourceUrl);
    const url = URL.createObjectURL(blob);
    setSourceUrl(url);
    setRotation(0);
    setProcessedPreview(null);
    setError(null);
    try {
      const img = await loadImageElement(url);
      setCorners(detectDocumentCorners(img));
    } catch {
      setError(t.errInvalidImage);
    }
  };

  const handleImportFile = async (files: FileList | null) => {
    if (!files || !files[0]) return;
    const file = files[0];
    const check = validateImageFile(file);
    if (!check.valid) {
      setError(t[check.errorKey as keyof typeof t] as string);
      return;
    }
    await loadSourceBlob(file);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (draggingCorner === null || !overlayRef.current) return;
    const rect = overlayRef.current.getBoundingClientRect();
    const x = Math.max(0.01, Math.min(0.99, (e.clientX - rect.left) / rect.width));
    const y = Math.max(0.01, Math.min(0.99, (e.clientY - rect.top) / rect.height));
    setCorners((prev) => {
      const next = [...prev] as [Point, Point, Point, Point];
      next[draggingCorner] = {x, y};
      return next;
    });
  };

  const runWarpAndFilter = async () => {
    if (!sourceUrl) return;
    setError(null);
    setProgress({active: true, value: 25, message: t.processing});

    try {
      const img = await loadImageElement(sourceUrl);
      const srcW = Math.min(1600, img.naturalWidth);
      const srcH = Math.round((img.naturalHeight / img.naturalWidth) * srcW);

      const srcCanvas = document.createElement('canvas');
      srcCanvas.width = srcW;
      srcCanvas.height = srcH;
      const srcCtx = srcCanvas.getContext('2d');
      if (!srcCtx) throw new Error('Canvas error');
      srcCtx.drawImage(img, 0, 0, srcW, srcH);
      const srcData = srcCtx.getImageData(0, 0, srcW, srcH).data;

      const [tl, tr, br, bl] = corners;
      const topW = Math.hypot((tr.x - tl.x) * srcW, (tr.y - tl.y) * srcH);
      const botW = Math.hypot((br.x - bl.x) * srcW, (br.y - bl.y) * srcH);
      const leftH = Math.hypot((bl.x - tl.x) * srcW, (bl.y - tl.y) * srcH);
      const rightH = Math.hypot((br.x - tr.x) * srcW, (br.y - tr.y) * srcH);

      const outW = Math.max(200, Math.min(1400, Math.round(Math.max(topW, botW))));
      const outH = Math.max(200, Math.min(1800, Math.round(Math.max(leftH, rightH))));

      const H = computeSquareToQuadHomography(
        {x: tl.x * srcW, y: tl.y * srcH},
        {x: tr.x * srcW, y: tr.y * srcH},
        {x: br.x * srcW, y: br.y * srcH},
        {x: bl.x * srcW, y: bl.y * srcH},
      );

      const warpCanvas = document.createElement('canvas');
      warpCanvas.width = outW;
      warpCanvas.height = outH;
      const warpCtx = warpCanvas.getContext('2d');
      if (!warpCtx) throw new Error('Canvas error');
      const dstImg = warpCtx.createImageData(outW, outH);
      const dst = dstImg.data;

      for (let y = 0; y < outH; y++) {
        const v = y / (outH - 1);
        for (let x = 0; x < outW; x++) {
          const u = x / (outW - 1);
          const denom = H[6] * u + H[7] * v + H[8];
          const sx = (H[0] * u + H[1] * v + H[2]) / denom;
          const sy = (H[3] * u + H[4] * v + H[5]) / denom;

          const ix = Math.max(0, Math.min(srcW - 1, Math.round(sx)));
          const iy = Math.max(0, Math.min(srcH - 1, Math.round(sy)));
          const si = (iy * srcW + ix) * 4;
          const di = (y * outW + x) * 4;

          let r = srcData[si];
          let g = srcData[si + 1];
          let b = srcData[si + 2];

          if (filter === 'color') {
            // Boost document contrast & whiten paper slightly
            r = Math.min(255, Math.max(0, (r - 128) * 1.28 + 142));
            g = Math.min(255, Math.max(0, (g - 128) * 1.28 + 142));
            b = Math.min(255, Math.max(0, (b - 128) * 1.28 + 142));
          } else if (filter === 'grayscale') {
            const lum = Math.min(255, Math.max(0, (0.299 * r + 0.587 * g + 0.114 * b - 120) * 1.25 + 135));
            r = g = b = lum;
          } else if (filter === 'bw') {
            const lum = 0.299 * r + 0.587 * g + 0.114 * b;
            const bwVal = lum > 142 ? 255 : Math.max(0, (lum - 30) * 0.45);
            r = g = b = bwVal;
          }

          dst[di] = r;
          dst[di + 1] = g;
          dst[di + 2] = b;
          dst[di + 3] = 255;
        }
      }

      warpCtx.putImageData(dstImg, 0, 0);

      // Apply user rotation
      let finalCanvas = warpCanvas;
      if (rotation !== 0) {
        const rot90 = rotation === 90 || rotation === 270;
        const rc = document.createElement('canvas');
        rc.width = rot90 ? outH : outW;
        rc.height = rot90 ? outW : outH;
        const rctx = rc.getContext('2d');
        if (rctx) {
          rctx.translate(rc.width / 2, rc.height / 2);
          rctx.rotate((rotation * Math.PI) / 180);
          rctx.drawImage(warpCanvas, -outW / 2, -outH / 2);
          finalCanvas = rc;
        }
      }

      const blob = await canvasToBlob(finalCanvas, 'image/jpeg', 0.9);
      const dataUrl = finalCanvas.toDataURL('image/jpeg', 0.85);
      setProcessedPreview({dataUrl, blob});
    } catch {
      setError(t.errGeneric);
    } finally {
      setProgress({active: false, value: 0, message: ''});
    }
  };

  const addProcessedToPages = () => {
    if (!processedPreview) return;
    setScannedPages((prev) => [
      ...prev,
      {
        id: `scan_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        dataUrl: processedPreview.dataUrl,
        blob: processedPreview.blob,
      },
    ]);
    if (sourceUrl) URL.revokeObjectURL(sourceUrl);
    setSourceUrl(null);
    setProcessedPreview(null);
  };

  const exportScanPdf = async () => {
    if (scannedPages.length === 0) return;
    setProgress({active: true, value: 15, message: t.processing});
    try {
      const pdfDoc = await PDFDocument.create();
      for (let i = 0; i < scannedPages.length; i++) {
        setProgress({
          active: true,
          value: Math.round(((i + 0.5) / scannedPages.length) * 85),
          message: `${t.page} ${i + 1}/${scannedPages.length}`,
        });
        const bytes = new Uint8Array(await scannedPages[i].blob.arrayBuffer());
        const img = await pdfDoc.embedJpg(bytes);
        const isLandscape = img.width > img.height;
        const pageW = isLandscape ? 841.89 : 595.28;
        const pageH = isLandscape ? 595.28 : 841.89;
        const page = pdfDoc.addPage([pageW, pageH]);
        const ratio = Math.min((pageW - 24) / img.width, (pageH - 24) / img.height);
        const w = img.width * ratio;
        const h = img.height * ratio;
        page.drawImage(img, {x: (pageW - w) / 2, y: (pageH - h) / 2, width: w, height: h});
      }
      const pdfBytes = await pdfDoc.save();
      const blob = new Blob([new Uint8Array(pdfBytes)], {type: 'application/pdf'});
      const fileName = `PDFSmart_Scan_${new Date().toISOString().slice(0, 10)}.pdf`;

      await addRecentFile({
        name: fileName,
        toolId: 'document-scanner',
        mimeType: 'application/pdf',
        size: blob.size,
        pageCount: scannedPages.length,
        blob,
      });

      setResult({blob, fileName, pageCount: scannedPages.length});
    } catch {
      setError(t.errGeneric);
    } finally {
      setProgress({active: false, value: 0, message: ''});
    }
  };

  return (
    <ToolShell toolId="document-scanner" error={error}>
      {result ? (
        <ResultCard
          fileName={result.fileName}
          blob={result.blob}
          pageCount={result.pageCount}
          onReset={() => {
            setResult(null);
            setScannedPages([]);
            setProcessedPreview(null);
            setSourceUrl(null);
          }}
        />
      ) : (
        <>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={(e) => {
              void handleImportFile(e.target.files);
              e.target.value = '';
            }}
            className="hidden"
          />
          <input
            ref={cameraFallbackRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={(e) => {
              void handleImportFile(e.target.files);
              e.target.value = '';
            }}
            className="hidden"
          />

          {/* Capture Bar */}
          {!sourceUrl && !cameraActive && (
            <div className="rounded-2xl border border-[#EDE8FF] dark:border-[#2C2552] bg-white dark:bg-[#1B1636] p-6 text-center space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 flex items-center justify-center mx-auto">
                <Scan className="w-6 h-6" />
              </div>
              <div className="flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    void startCamera();
                  }}
                  className="min-h-[48px] px-5 rounded-xl bg-[#5B3DF5] text-white text-sm font-bold hover:bg-[#4F32E0] inline-flex items-center gap-2"
                >
                  <Camera className="w-4 h-4" />
                  <span>{t.scanner.openCamera}</span>
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="min-h-[48px] px-5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm font-semibold inline-flex items-center gap-2"
                >
                  <Upload className="w-4 h-4" />
                  <span>{t.scanner.importGallery}</span>
                </button>
              </div>
            </div>
          )}

          {/* Live Camera Preview */}
          {cameraActive && (
            <div className="rounded-2xl border border-[#EDE8FF] dark:border-[#2C2552] bg-slate-950 overflow-hidden">
              <video ref={videoRef} playsInline muted className="w-full max-h-[460px] object-contain mx-auto" />
              <div className="p-4 bg-slate-900 flex items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    void captureFromVideo();
                  }}
                  className="min-h-[48px] px-6 rounded-xl bg-[#5B3DF5] text-white text-sm font-bold hover:bg-[#4F32E0] inline-flex items-center gap-2"
                >
                  <Camera className="w-4 h-4" />
                  <span>{t.scanner.capturePhoto}</span>
                </button>
                <button
                  type="button"
                  onClick={stopCamera}
                  className="min-h-[48px] px-4 rounded-xl bg-slate-800 text-slate-200 text-sm font-semibold inline-flex items-center gap-2"
                >
                  <VideoOff className="w-4 h-4" />
                  <span>{t.scanner.stopCamera}</span>
                </button>
              </div>
            </div>
          )}

          {/* Corner Adjustment & Filter Workspace */}
          {sourceUrl && (
            <div className="rounded-2xl border border-[#EDE8FF] dark:border-[#2C2552] bg-white dark:bg-[#1B1636] p-4 space-y-4">
              <p className="text-xs text-slate-600 dark:text-slate-400">{t.scanner.dragCornersHint}</p>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
                {/* Interactive 4-Corner Perspective Quad */}
                <div
                  ref={overlayRef}
                  onPointerMove={handlePointerMove}
                  onPointerUp={() => setDraggingCorner(null)}
                  onPointerLeave={() => setDraggingCorner(null)}
                  className="relative select-none touch-none rounded-xl overflow-hidden bg-slate-950 mx-auto max-w-full"
                >
                  <img src={sourceUrl} alt="Document source" className="w-full max-h-[420px] object-contain block" />
                  <svg
                    className="absolute inset-0 w-full h-full pointer-events-none"
                    viewBox="0 0 100 100"
                    preserveAspectRatio="none"
                  >
                    <polygon
                      points={corners.map((p) => `${p.x * 100},${p.y * 100}`).join(' ')}
                      fill="rgba(91,61,245,0.16)"
                      stroke="#5B3DF5"
                      strokeWidth="0.7"
                    />
                  </svg>
                  {corners.map((pt, idx) => (
                    <button
                      key={idx}
                      type="button"
                      aria-label={`Corner ${idx + 1}`}
                      onPointerDown={(e) => {
                        e.currentTarget.setPointerCapture(e.pointerId);
                        setDraggingCorner(idx);
                      }}
                      className="absolute w-8 h-8 -ml-4 -mt-4 rounded-full bg-[#5B3DF5] border-2 border-white shadow-md cursor-grab active:cursor-grabbing"
                      style={{left: `${pt.x * 100}%`, top: `${pt.y * 100}%`}}
                    />
                  ))}
                </div>

                {/* Controls & Warped Preview */}
                <div className="space-y-4">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                    {(
                      [
                        {id: 'original', label: t.scanner.filterOriginal},
                        {id: 'color', label: t.scanner.filterColor},
                        {id: 'grayscale', label: t.scanner.filterGrayscale},
                        {id: 'bw', label: t.scanner.filterBw},
                      ] as {id: FilterMode; label: string}[]
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setFilter(f.id)}
                        className={`min-h-[40px] px-2 rounded-xl text-xs font-semibold border transition ${
                          filter === f.id
                            ? 'bg-[#5B3DF5] text-white border-[#5B3DF5] shadow-sm shadow-[#5B3DF5]/25'
                            : 'border-[#EDE8FF] dark:border-slate-700 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setRotation((r) => (r + 90) % 360)}
                      className="min-h-[42px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5"
                    >
                      <RotateCw className="w-4 h-4" />
                      <span>{t.rotateRight} ({rotation}°)</span>
                    </button>

                    <button
                      type="button"
                      onClick={async () => {
                        const img = await loadImageElement(sourceUrl);
                        setCorners(detectDocumentCorners(img));
                      }}
                      className="min-h-[42px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200"
                    >
                      {t.scanner.autoDetect}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        void runWarpAndFilter();
                      }}
                      className="min-h-[42px] px-4 rounded-xl bg-[#5B3DF5] text-white text-xs font-bold hover:bg-[#4F32E0]"
                    >
                      {t.scanner.applyPerspective}
                    </button>
                  </div>

                  {processedPreview && (
                    <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/60 p-3 space-y-3 bg-slate-50 dark:bg-slate-950">
                      <img
                        src={processedPreview.dataUrl}
                        alt="Enhanced scan"
                        className="max-h-[260px] mx-auto rounded-lg object-contain"
                      />
                      <button
                        type="button"
                        onClick={addProcessedToPages}
                        className="w-full min-h-[44px] rounded-xl bg-emerald-600 text-white text-sm font-bold hover:bg-emerald-700 inline-flex items-center justify-center gap-2"
                      >
                        <Check className="w-4 h-4" />
                        <span>{t.scanner.addCurrentPage}</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          <ProgressOverlay active={progress.active} progress={progress.value} message={progress.message} />

          {/* Multi-page Scan Queue */}
          {scannedPages.length > 0 && (
            <div className="rounded-2xl border border-[#EDE8FF] dark:border-[#2C2552] bg-white dark:bg-[#1B1636] p-4 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  {t.scanner.scannedPages} ({scannedPages.length})
                </h2>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{t.addMore}</span>
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {scannedPages.map((p, idx) => (
                  <div key={p.id} className="relative rounded-xl border border-[#EDE8FF] dark:border-[#2C2552] p-2">
                    <img src={p.dataUrl} alt={`Scan ${idx + 1}`} className="w-full h-36 object-contain rounded" />
                    <div className="mt-1.5 flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-700 dark:text-slate-300 tabular-nums">
                        {t.page} {idx + 1}
                      </span>
                      <button
                        type="button"
                        onClick={() => setScannedPages((prev) => prev.filter((item) => item.id !== p.id))}
                        aria-label={t.remove}
                        className="min-h-[34px] min-w-[34px] rounded-lg text-slate-400 hover:text-red-600 flex items-center justify-center"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <button
                type="button"
                disabled={progress.active}
                onClick={() => {
                  void exportScanPdf();
                }}
                className="w-full sm:w-auto min-h-[48px] px-6 rounded-xl bg-[#5B3DF5] text-white text-sm font-bold hover:bg-[#4F32E0]"
              >
                {t.scanner.exportPdf} ({scannedPages.length})
              </button>
            </div>
          )}
        </>
      )}
    </ToolShell>
  );
};
