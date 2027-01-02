import React, {useEffect, useRef, useState} from 'react';
import {
  ArrowLeft,
  Camera,
  Check,
  Copy,
  Eraser,
  FileText,
  Loader2,
  PenTool,
  Pencil,
  Plus,
  RotateCcw,
  Scan,
  Trash2,
  Undo2,
  Upload,
  VideoOff,
  X,
} from 'lucide-react';
import {PDFDocument} from 'pdf-lib';
import {createWorker} from 'tesseract.js';
import {useApp} from '../../context/AppContext';
import {canvasToBlob, loadImageElement, validateImageFile} from '../../lib/fileUtils';
import {
  SCAN_FILTERS,
  ScanFilterId,
  applyScanFilterToCanvas,
  formatDefaultScanDocName,
  sanitizePdfBaseName,
} from '../../lib/scanFilters';
import {getSavedSignatures} from '../../lib/storage';
import {ProgressOverlay} from '../common/ProgressOverlay';
import {ResultCard} from '../common/ResultCard';
import {ToolShell} from '../common/ToolShell';

type EditorStage = 'capture' | 'crop' | 'enhance';

interface Point {
  x: number; // normalized 0..1
  y: number;
}

interface ScannedPage {
  id: string;
  dataUrl: string;
  blob: Blob;
}

interface Stroke {
  points: Point[];
  color: string;
  width: number;
  isHighlight: boolean;
}

interface PlacedSignature {
  dataUrl: string;
  x: number; // normalized 0..1 center
  y: number;
  w: number; // normalized width
}

/**
 * Computes projective 3x3 homography matrix mapping unit square [0..1]^2 -> quad [tl, tr, br, bl].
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

  return [
    tr.x - tl.x + g * tr.x,
    bl.x - tl.x + h * bl.x,
    tl.x,
    tr.y - tl.y + g * tr.y,
    bl.y - tl.y + h * bl.y,
    tl.y,
    g,
    h,
    1,
  ];
}

function detectDocumentCorners(img: HTMLImageElement): [Point, Point, Point, Point] {
  const w = 160;
  const h = Math.max(80, Math.round((img.naturalHeight / img.naturalWidth) * w));
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  const fallback: [Point, Point, Point, Point] = [
    {x: 0.06, y: 0.06},
    {x: 0.94, y: 0.06},
    {x: 0.94, y: 0.94},
    {x: 0.06, y: 0.94},
  ];
  if (!ctx) return fallback;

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
    return fallback;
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

function rotateCanvas90Left(src: HTMLCanvasElement): HTMLCanvasElement {
  const out = document.createElement('canvas');
  out.width = src.height;
  out.height = src.width;
  const ctx = out.getContext('2d');
  if (ctx) {
    ctx.translate(0, out.height);
    ctx.rotate(-Math.PI / 2);
    ctx.drawImage(src, 0, 0);
  }
  return out;
}

export const DocumentScannerTool: React.FC = () => {
  const {t, language, addRecentFile} = useApp();
  const [stage, setStage] = useState<EditorStage>('capture');
  const [docName, setDocName] = useState(() => formatDefaultScanDocName());
  const [editingTitle, setEditingTitle] = useState(false);

  const [cameraActive, setCameraActive] = useState(false);
  const [sourceUrl, setSourceUrl] = useState<string | null>(null);
  const [corners, setCorners] = useState<[Point, Point, Point, Point]>([
    {x: 0.06, y: 0.06},
    {x: 0.94, y: 0.06},
    {x: 0.94, y: 0.94},
    {x: 0.06, y: 0.94},
  ]);
  const [draggingCorner, setDraggingCorner] = useState<number | null>(null);

  // Enhance stage state (CamScanner-style full dark editor)
  const [filter, setFilter] = useState<ScanFilterId>('magic_color');
  const [enhancedUrl, setEnhancedUrl] = useState<string | null>(null);
  const [filterThumbs, setFilterThumbs] = useState<Partial<Record<ScanFilterId, string>>>({});
  const [filterBusy, setFilterBusy] = useState(false);

  // Inline Markup state
  const [markupActive, setMarkupActive] = useState(false);
  const [markupColor, setMarkupColor] = useState('#1D4ED8');
  const [markupHighlight, setMarkupHighlight] = useState(false);
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [activeStroke, setActiveStroke] = useState<Stroke | null>(null);

  // Inline Signature state
  const [showSigModal, setShowSigModal] = useState(false);
  const [placedSig, setPlacedSig] = useState<PlacedSignature | null>(null);
  const [draggingSig, setDraggingSig] = useState(false);
  const sigPadRef = useRef<HTMLCanvasElement>(null);
  const sigDrawingRef = useRef(false);
  const sigHasInkRef = useRef(false);

  // Inline OCR ("To Text") state
  const [showOcrModal, setShowOcrModal] = useState(false);
  const [ocrLoading, setOcrLoading] = useState(false);
  const [ocrText, setOcrText] = useState('');
  const [ocrCopied, setOcrCopied] = useState(false);
  const ocrWorkerRef = useRef<Awaited<ReturnType<typeof createWorker>> | null>(null);

  const [scannedPages, setScannedPages] = useState<ScannedPage[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState({active: false, value: 0, message: ''});
  const [result, setResult] = useState<{blob: Blob; fileName: string; pageCount: number} | null>(null);

  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const cropOverlayRef = useRef<HTMLDivElement>(null);
  const previewOverlayRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraFallbackRef = useRef<HTMLInputElement>(null);
  const sourceUrlRef = useRef<string | null>(null);
  const warpedCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const filteredCanvasRef = useRef<HTMLCanvasElement | null>(null);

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
      if (warpedCanvasRef.current) {
        warpedCanvasRef.current.width = 0;
        warpedCanvasRef.current.height = 0;
      }
      if (filteredCanvasRef.current) {
        filteredCanvasRef.current.width = 0;
        filteredCanvasRef.current.height = 0;
      }
      if (ocrWorkerRef.current) {
        void ocrWorkerRef.current.terminate();
        ocrWorkerRef.current = null;
      }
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
    setStrokes([]);
    setActiveStroke(null);
    setPlacedSig(null);
    setMarkupActive(false);
    setError(null);
    try {
      const img = await loadImageElement(url);
      setCorners(detectDocumentCorners(img));
      setStage('crop');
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
    stopCamera();
    await loadSourceBlob(file);
  };

  const handleCropPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (draggingCorner === null || !cropOverlayRef.current) return;
    const rect = cropOverlayRef.current.getBoundingClientRect();
    const x = Math.max(0.01, Math.min(0.99, (e.clientX - rect.left) / rect.width));
    const y = Math.max(0.01, Math.min(0.99, (e.clientY - rect.top) / rect.height));
    setCorners((prev) => {
      const next = [...prev] as [Point, Point, Point, Point];
      next[draggingCorner] = {x, y};
      return next;
    });
  };

  const generateFilterThumbnails = (baseCanvas: HTMLCanvasElement) => {
    const tw = 96;
    const th = Math.max(64, Math.round((baseCanvas.height / Math.max(1, baseCanvas.width)) * tw));
    const thumbBase = document.createElement('canvas');
    thumbBase.width = tw;
    thumbBase.height = th;
    const tctx = thumbBase.getContext('2d');
    if (!tctx) return;
    tctx.drawImage(baseCanvas, 0, 0, tw, th);

    const out: Partial<Record<ScanFilterId, string>> = {};
    const scratch = document.createElement('canvas');
    for (const meta of SCAN_FILTERS) {
      applyScanFilterToCanvas(thumbBase, meta.id, scratch);
      out[meta.id] = scratch.toDataURL('image/jpeg', 0.72);
    }
    thumbBase.width = 0;
    thumbBase.height = 0;
    scratch.width = 0;
    scratch.height = 0;
    setFilterThumbs(out);
  };

  const applyFilterToWarped = (nextFilter: ScanFilterId) => {
    const base = warpedCanvasRef.current;
    if (!base) return;
    setFilterBusy(true);
    window.requestAnimationFrame(() => {
      try {
        const out = applyScanFilterToCanvas(base, nextFilter, filteredCanvasRef.current ?? undefined);
        filteredCanvasRef.current = out;
        setEnhancedUrl(out.toDataURL('image/jpeg', 0.88));
      } finally {
        setFilterBusy(false);
      }
    });
  };

  const handleConfirmCrop = async () => {
    if (!sourceUrl) return;
    setError(null);
    setProgress({active: true, value: 30, message: language === 'hi' ? 'पेज साफ़ किया जा रहा है...' : 'Enhancing scan...'});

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

      const outW = Math.max(240, Math.min(1300, Math.round(Math.max(topW, botW))));
      const outH = Math.max(240, Math.min(1700, Math.round(Math.max(leftH, rightH))));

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
        const v = y / Math.max(1, outH - 1);
        for (let x = 0; x < outW; x++) {
          const u = x / Math.max(1, outW - 1);
          const denom = H[6] * u + H[7] * v + H[8];
          const sx = (H[0] * u + H[1] * v + H[2]) / denom;
          const sy = (H[3] * u + H[4] * v + H[5]) / denom;

          const ix = Math.max(0, Math.min(srcW - 1, Math.round(sx)));
          const iy = Math.max(0, Math.min(srcH - 1, Math.round(sy)));
          const si = (iy * srcW + ix) * 4;
          const di = (y * outW + x) * 4;

          dst[di] = srcData[si];
          dst[di + 1] = srcData[si + 1];
          dst[di + 2] = srcData[si + 2];
          dst[di + 3] = 255;
        }
      }
      warpCtx.putImageData(dstImg, 0, 0);
      srcCanvas.width = 0;
      srcCanvas.height = 0;

      warpedCanvasRef.current = warpCanvas;
      const initialFilter: ScanFilterId = filter || 'magic_color';
      setFilter(initialFilter);
      generateFilterThumbnails(warpCanvas);

      const enhanced = applyScanFilterToCanvas(warpCanvas, initialFilter, filteredCanvasRef.current ?? undefined);
      filteredCanvasRef.current = enhanced;
      setEnhancedUrl(enhanced.toDataURL('image/jpeg', 0.88));
      setStrokes([]);
      setActiveStroke(null);
      setPlacedSig(null);
      setMarkupActive(false);
      setStage('enhance');
    } catch {
      setError(t.errGeneric);
    } finally {
      setProgress({active: false, value: 0, message: ''});
    }
  };

  const handleSelectFilter = (next: ScanFilterId) => {
    setFilter(next);
    applyFilterToWarped(next);
  };

  const handleRotateLeft = () => {
    if (!warpedCanvasRef.current) return;
    const rotated = rotateCanvas90Left(warpedCanvasRef.current);
    warpedCanvasRef.current.width = 0;
    warpedCanvasRef.current.height = 0;
    warpedCanvasRef.current = rotated;
    setStrokes([]);
    setPlacedSig(null);
    generateFilterThumbnails(rotated);
    applyFilterToWarped(filter);
  };

  // Markup pointer handlers
  const getPreviewPoint = (clientX: number, clientY: number): Point | null => {
    const el = previewOverlayRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    return {
      x: Math.max(0, Math.min(1, (clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (clientY - rect.top) / rect.height)),
    };
  };

  const onOverlayPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!markupActive) return;
    const pt = getPreviewPoint(e.clientX, e.clientY);
    if (!pt) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setActiveStroke({
      points: [pt],
      color: markupHighlight ? '#FACC15' : markupColor,
      width: markupHighlight ? 0.032 : 0.0055,
      isHighlight: markupHighlight,
    });
  };

  const onOverlayPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const pt = getPreviewPoint(e.clientX, e.clientY);
    if (!pt) return;
    if (draggingSig && placedSig) {
      setPlacedSig({...placedSig, x: Math.max(0.1, Math.min(0.9, pt.x)), y: Math.max(0.08, Math.min(0.94, pt.y))});
      return;
    }
    if (activeStroke) {
      setActiveStroke({...activeStroke, points: [...activeStroke.points, pt]});
    }
  };

  const onOverlayPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setDraggingSig(false);
    if (activeStroke && activeStroke.points.length > 0) {
      setStrokes((prev) => [...prev, activeStroke]);
    }
    setActiveStroke(null);
  };

  const buildCompositedCanvas = async (): Promise<HTMLCanvasElement> => {
    const base = filteredCanvasRef.current ?? warpedCanvasRef.current;
    if (!base) throw new Error('No scanned image');
    const out = document.createElement('canvas');
    out.width = base.width;
    out.height = base.height;
    const ctx = out.getContext('2d');
    if (!ctx) return out;
    ctx.drawImage(base, 0, 0);

    for (const s of strokes) {
      if (s.points.length === 0) continue;
      ctx.save();
      ctx.strokeStyle = s.color;
      ctx.lineWidth = Math.max(2, s.width * out.width);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.globalAlpha = s.isHighlight ? 0.36 : 1;
      ctx.beginPath();
      s.points.forEach((pt, idx) => {
        const px = pt.x * out.width;
        const py = pt.y * out.height;
        if (idx === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      if (s.points.length === 1) {
        ctx.lineTo(s.points[0].x * out.width + 0.5, s.points[0].y * out.height + 0.5);
      }
      ctx.stroke();
      ctx.restore();
    }

    if (placedSig) {
      const sigImg = await loadImageElement(placedSig.dataUrl);
      const sw = placedSig.w * out.width;
      const sh = (sigImg.naturalHeight / Math.max(1, sigImg.naturalWidth)) * sw;
      ctx.drawImage(sigImg, placedSig.x * out.width - sw / 2, placedSig.y * out.height - sh / 2, sw, sh);
    }

    return out;
  };

  const handleSavePage = async () => {
    try {
      const comp = await buildCompositedCanvas();
      const blob = await canvasToBlob(comp, 'image/jpeg', 0.9);
      const dataUrl = comp.toDataURL('image/jpeg', 0.85);
      comp.width = 0;
      comp.height = 0;

      setScannedPages((prev) => [
        ...prev,
        {
          id: `scan_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          dataUrl,
          blob,
        },
      ]);

      if (sourceUrl) URL.revokeObjectURL(sourceUrl);
      setSourceUrl(null);
      setEnhancedUrl(null);
      setStrokes([]);
      setPlacedSig(null);
      setMarkupActive(false);
      setStage('capture');
    } catch {
      setError(t.errGeneric);
    }
  };

  // Inline OCR ("To Text") directly on enhanced page
  const handleRunToText = async () => {
    if (!filteredCanvasRef.current) return;
    setShowOcrModal(true);
    setOcrLoading(true);
    setOcrText('');
    setOcrCopied(false);
    try {
      const comp = await buildCompositedCanvas();
      const worker = await createWorker('eng+hin');
      ocrWorkerRef.current = worker;
      const {data} = await worker.recognize(comp);
      await worker.terminate();
      ocrWorkerRef.current = null;
      comp.width = 0;
      comp.height = 0;
      setOcrText((data.text || '').trim());
    } catch {
      setOcrText('');
      setError(t.errGeneric);
    } finally {
      setOcrLoading(false);
    }
  };

  // Signature pad helpers
  const clearSigPad = () => {
    const c = sigPadRef.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    ctx?.clearRect(0, 0, c.width, c.height);
    sigHasInkRef.current = false;
  };

  const applyDrawnSignature = () => {
    const c = sigPadRef.current;
    if (!c || !sigHasInkRef.current) return;
    setPlacedSig({dataUrl: c.toDataURL('image/png'), x: 0.72, y: 0.84, w: 0.3});
    setShowSigModal(false);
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
      const fileName = `${sanitizePdfBaseName(docName)}.pdf`;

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

  const savedSigs = showSigModal ? getSavedSignatures() : [];

  const hiddenFileInputs = (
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
    </>
  );

  // --- FULL-SCREEN LIVE CAMERA VIEWFINDER (fits 100% on one screen) ---
  if (cameraActive && !result) {
    return (
      <div className="fixed inset-0 z-50 h-dvh bg-[#050608] text-white flex flex-col overflow-hidden">
        {hiddenFileInputs}
        <header className="pt-safe px-3 h-14 flex items-center justify-between gap-2 shrink-0 bg-[#050608]/95 border-b border-white/10">
          <button
            type="button"
            onClick={stopCamera}
            aria-label={t.back}
            className="min-h-[42px] min-w-[42px] rounded-full hover:bg-white/10 flex items-center justify-center shrink-0"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <span className="text-sm font-bold truncate">
            {language === 'hi' ? 'दस्तावेज़ स्कैन करें' : 'Scan Document'}
          </span>
          {scannedPages.length > 0 ? (
            <span className="px-2.5 py-1 rounded-full bg-emerald-500/20 text-emerald-300 text-xs font-bold tabular-nums shrink-0 whitespace-nowrap">
              {scannedPages.length} {t.pages}
            </span>
          ) : (
            <span className="w-[42px] shrink-0" />
          )}
        </header>

        <div className="flex-1 min-h-0 relative bg-black overflow-hidden">
          <video ref={videoRef} playsInline muted className="w-full h-full object-cover block" />
          {/* Subtle alignment frame guide */}
          <div className="pointer-events-none absolute inset-6 border border-dashed border-white/35 rounded-xl" />
        </div>

        <div className="pb-safe px-6 py-4 bg-[#050608] border-t border-white/10 flex items-center justify-between gap-4 shrink-0">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex flex-col items-center gap-1 min-w-[60px] py-1 text-white/85 hover:text-white shrink-0"
          >
            <Upload className="w-5 h-5" />
            <span className="text-[11px] font-medium whitespace-nowrap">
              {language === 'hi' ? 'गैलरी' : 'Gallery'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              void captureFromVideo();
            }}
            aria-label={t.scanner.capturePhoto}
            className="w-[70px] h-[70px] rounded-full border-[4px] border-white p-1 flex items-center justify-center active:scale-95 transition shrink-0"
          >
            <span className="w-full h-full rounded-full bg-[#10B981] hover:bg-[#059669] flex items-center justify-center">
              <Camera className="w-6 h-6 text-white" />
            </span>
          </button>

          <button
            type="button"
            onClick={stopCamera}
            className="flex flex-col items-center gap-1 min-w-[60px] py-1 text-white/85 hover:text-white shrink-0"
          >
            <VideoOff className="w-5 h-5" />
            <span className="text-[11px] font-medium whitespace-nowrap">
              {language === 'hi' ? 'बंद करें' : 'Close'}
            </span>
          </button>
        </div>
      </div>
    );
  }

  // --- FULL-SCREEN 4-CORNER PERSPECTIVE CROP (fits 100% on one screen) ---
  if (stage === 'crop' && sourceUrl && !result) {
    return (
      <div className="fixed inset-0 z-50 h-dvh bg-[#050608] text-white flex flex-col overflow-hidden">
        <ProgressOverlay active={progress.active} progress={progress.value} message={progress.message} />

        <header className="pt-safe px-3 h-14 flex items-center justify-between gap-2 shrink-0 bg-[#050608] border-b border-white/10">
          <button
            type="button"
            onClick={() => {
              if (sourceUrl) URL.revokeObjectURL(sourceUrl);
              setSourceUrl(null);
              setStage('capture');
            }}
            aria-label={t.back}
            className="min-h-[42px] min-w-[42px] rounded-full hover:bg-white/10 flex items-center justify-center shrink-0"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <span className="text-sm font-bold truncate">
            {language === 'hi' ? 'कोने सेट करें' : 'Adjust Corners'}
          </span>
          <button
            type="button"
            onClick={async () => {
              const img = await loadImageElement(sourceUrl);
              setCorners(detectDocumentCorners(img));
            }}
            className="min-h-[36px] px-3 rounded-full border border-white/25 text-xs font-semibold text-white hover:bg-white/10 whitespace-nowrap shrink-0"
          >
            {language === 'hi' ? 'ऑटो' : 'Auto'}
          </button>
        </header>

        <div className="flex-1 min-h-0 flex items-center justify-center p-4 overflow-hidden">
          <div
            ref={cropOverlayRef}
            onPointerMove={handleCropPointerMove}
            onPointerUp={() => setDraggingCorner(null)}
            onPointerLeave={() => setDraggingCorner(null)}
            className="relative select-none touch-none max-w-full max-h-full inline-flex items-center justify-center bg-black"
          >
            <img
              src={sourceUrl}
              alt="Document source"
              draggable={false}
              className="block max-w-full max-h-[calc(100dvh-160px)] w-auto h-auto object-contain pointer-events-none"
            />
            <svg
              className="absolute inset-0 w-full h-full pointer-events-none"
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
            >
              <polygon
                points={corners.map((p) => `${p.x * 100},${p.y * 100}`).join(' ')}
                fill="rgba(16,185,129,0.16)"
                stroke="#10B981"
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
                className="absolute w-9 h-9 -ml-4.5 -mt-4.5 rounded-full bg-[#10B981] border-2 border-white shadow-lg cursor-grab active:cursor-grabbing"
                style={{left: `${pt.x * 100}%`, top: `${pt.y * 100}%`}}
              />
            ))}
          </div>
        </div>

        <div className="pb-safe px-4 py-3 bg-[#050608] border-t border-white/10 flex items-center justify-between gap-3 shrink-0">
          <p className="text-xs text-white/70 truncate">{t.scanner.dragCornersHint}</p>
          <button
            type="button"
            onClick={() => {
              void handleConfirmCrop();
            }}
            className="min-h-[46px] px-5 rounded-full bg-[#10B981] hover:bg-[#059669] text-white text-sm font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 shadow-lg shadow-emerald-500/25"
          >
            <span>{language === 'hi' ? 'आगे' : 'Next'}</span>
            <Check className="w-4 h-4" />
          </button>
        </div>
      </div>
    );
  }

  // --- FULL-SCREEN DARK CAMSCANNER-STYLE ENHANCE EDITOR ---
  if (stage === 'enhance' && enhancedUrl && !result) {
    return (
      <div className="fixed inset-0 z-50 h-dvh bg-[#050608] text-white flex flex-col overflow-hidden">
        <ProgressOverlay active={progress.active} progress={progress.value} message={progress.message} />

        {/* Top Bar: Back + Editable Document Name */}
        <header className="pt-safe px-3 h-14 flex items-center gap-3 shrink-0 bg-[#050608] border-b border-white/10">
          <button
            type="button"
            onClick={() => {
              setMarkupActive(false);
              setStage('crop');
            }}
            aria-label={t.back}
            className="min-h-[42px] min-w-[42px] rounded-full hover:bg-white/10 flex items-center justify-center shrink-0"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>

          <div className="min-w-0 flex-1">
            {editingTitle ? (
              <input
                type="text"
                autoFocus
                value={docName}
                onChange={(e) => setDocName(e.target.value)}
                onBlur={() => setEditingTitle(false)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') setEditingTitle(false);
                }}
                className="w-full bg-transparent border-b border-dashed border-emerald-400 text-[16px] font-semibold text-white outline-none py-0.5"
              />
            ) : (
              <button
                type="button"
                onClick={() => setEditingTitle(true)}
                className="max-w-full text-left border-b border-dashed border-white/50 pb-0.5 truncate block text-[16px] font-semibold text-white hover:border-emerald-400"
              >
                {docName}
              </button>
            )}
          </div>
        </header>

        {/* Centered Document Canvas */}
        <div className="flex-1 min-h-0 flex flex-col items-center justify-center p-3 overflow-hidden relative">
          {markupActive && (
            <div className="mb-2 flex items-center gap-2 bg-[#14171D] border border-white/15 rounded-full px-3 py-1.5 z-10">
              {(['#1D4ED8', '#DC2626', '#0F172A'] as const).map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => {
                    setMarkupHighlight(false);
                    setMarkupColor(c);
                  }}
                  aria-label={c}
                  className={`w-6 h-6 rounded-full border-2 ${
                    !markupHighlight && markupColor === c ? 'border-emerald-400 scale-110' : 'border-white/40'
                  }`}
                  style={{backgroundColor: c}}
                />
              ))}
              <button
                type="button"
                onClick={() => setMarkupHighlight(true)}
                className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                  markupHighlight ? 'bg-yellow-400 text-black' : 'bg-white/10 text-yellow-300'
                }`}
              >
                {language === 'hi' ? 'हाइलाइट' : 'Highlight'}
              </button>
              <button
                type="button"
                onClick={() => setStrokes((prev) => prev.slice(0, -1))}
                disabled={strokes.length === 0}
                aria-label="Undo"
                className="p-1 text-white/80 disabled:opacity-30"
              >
                <Undo2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setStrokes([])}
                disabled={strokes.length === 0}
                aria-label="Clear"
                className="p-1 text-white/80 disabled:opacity-30"
              >
                <Eraser className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setMarkupActive(false)}
                className="px-2.5 py-0.5 rounded-full bg-emerald-500 text-white text-[11px] font-bold"
              >
                {language === 'hi' ? 'हो गया' : 'Done'}
              </button>
            </div>
          )}

          <div
            ref={previewOverlayRef}
            onPointerDown={onOverlayPointerDown}
            onPointerMove={onOverlayPointerMove}
            onPointerUp={onOverlayPointerUp}
            onPointerCancel={onOverlayPointerUp}
            className={`relative max-w-full max-h-full flex items-center justify-center bg-white shadow-2xl overflow-hidden ${
              markupActive ? 'touch-none cursor-crosshair' : ''
            }`}
          >
            <img
              src={enhancedUrl}
              alt="Scanned document preview"
              draggable={false}
              className="block max-w-full max-h-[calc(100dvh-290px)] w-auto h-auto object-contain select-none pointer-events-none"
            />

            {/* Markup SVG Overlay */}
            <svg
              className="absolute inset-0 w-full h-full pointer-events-none"
              viewBox="0 0 1 1"
              preserveAspectRatio="none"
            >
              {[...strokes, ...(activeStroke ? [activeStroke] : [])].map((s, idx) => (
                <polyline
                  key={idx}
                  points={s.points.map((p) => `${p.x},${p.y}`).join(' ')}
                  fill="none"
                  stroke={s.color}
                  strokeWidth={s.width}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeOpacity={s.isHighlight ? 0.36 : 1}
                />
              ))}
            </svg>

            {/* Draggable Placed Signature */}
            {placedSig && (
              <div
                onPointerDown={(e) => {
                  e.stopPropagation();
                  previewOverlayRef.current?.setPointerCapture(e.pointerId);
                  setDraggingSig(true);
                }}
                style={{
                  left: `${placedSig.x * 100}%`,
                  top: `${placedSig.y * 100}%`,
                  width: `${placedSig.w * 100}%`,
                  transform: 'translate(-50%, -50%)',
                }}
                className="absolute touch-none cursor-move border border-dashed border-emerald-500 rounded p-0.5 bg-white/30"
              >
                <img src={placedSig.dataUrl} alt="Signature" draggable={false} className="w-full h-auto pointer-events-none" />
                <button
                  type="button"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={() => setPlacedSig(null)}
                  aria-label="Remove signature"
                  className="absolute -top-2.5 -right-2.5 w-5 h-5 rounded-full bg-rose-600 text-white flex items-center justify-center"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            )}

            {filterBusy && (
              <div className="absolute inset-0 bg-black/20 flex items-center justify-center">
                <Loader2 className="w-7 h-7 animate-spin text-emerald-400" />
              </div>
            )}
          </div>
        </div>

        {/* Filter Thumbnail Strip (CamScanner-style) */}
        <div className="px-3 pt-2.5 pb-2 bg-[#0B0D11] border-t border-white/10 shrink-0">
          <div className="flex items-start gap-2.5 overflow-x-auto no-scrollbar pb-1">
            {SCAN_FILTERS.map((meta) => {
              const active = filter === meta.id;
              const thumb = filterThumbs[meta.id];
              return (
                <button
                  key={meta.id}
                  type="button"
                  onClick={() => handleSelectFilter(meta.id)}
                  className="shrink-0 w-[72px] flex flex-col items-center gap-1 focus:outline-none"
                >
                  <div
                    className={`relative w-[68px] h-[68px] rounded-md overflow-hidden border-2 transition bg-white ${
                      active ? 'border-[#10B981] shadow-[0_0_0_1px_rgba(16,185,129,0.5)]' : 'border-white/15'
                    }`}
                  >
                    {thumb ? (
                      <img src={thumb} alt={meta.labelEn} className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full bg-slate-800" />
                    )}
                    {meta.badge && (
                      <span className="absolute top-0 right-0 bg-rose-500 text-white text-[9px] font-bold px-1.5 py-0.5 rounded-bl">
                        {meta.badge}
                      </span>
                    )}
                  </div>
                  <span
                    className={`text-[11px] font-semibold leading-tight truncate max-w-full ${
                      active ? 'text-[#34D399]' : 'text-white/75'
                    }`}
                  >
                    {language === 'hi' ? meta.labelHi : meta.labelEn}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Bottom Action Toolbar + Big Green Confirm FAB */}
        <div className="pb-safe px-3 py-2.5 bg-[#050608] border-t border-white/10 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-1 sm:gap-3 flex-1 min-w-0 justify-around">
            <button
              type="button"
              onClick={handleRotateLeft}
              className="flex flex-col items-center gap-1 min-w-[54px] py-1 text-white/85 hover:text-white"
            >
              <RotateCcw className="w-5 h-5" />
              <span className="text-[11px] font-medium">{language === 'hi' ? 'बाएँ' : 'Left'}</span>
            </button>

            <button
              type="button"
              onClick={() => setMarkupActive((v) => !v)}
              className={`flex flex-col items-center gap-1 min-w-[54px] py-1 ${
                markupActive ? 'text-[#34D399]' : 'text-white/85 hover:text-white'
              }`}
            >
              <Pencil className="w-5 h-5" />
              <span className="text-[11px] font-medium">{language === 'hi' ? 'मार्कअप' : 'Markup'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                void handleRunToText();
              }}
              className="flex flex-col items-center gap-1 min-w-[54px] py-1 text-white/85 hover:text-white"
            >
              <FileText className="w-5 h-5" />
              <span className="text-[11px] font-medium">{language === 'hi' ? 'टेक्स्ट' : 'To Text'}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowSigModal(true)}
              className="flex flex-col items-center gap-1 min-w-[54px] py-1 text-white/85 hover:text-white"
            >
              <PenTool className="w-5 h-5" />
              <span className="text-[11px] font-medium">{language === 'hi' ? 'हस्ताक्षर' : 'Signature'}</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              void handleSavePage();
            }}
            aria-label={t.scanner.addCurrentPage}
            className="w-14 h-14 rounded-full bg-[#10B981] hover:bg-[#059669] text-white flex items-center justify-center shadow-lg shadow-emerald-500/35 shrink-0 active:scale-95 transition"
          >
            <Check className="w-7 h-7 stroke-[2.8]" />
          </button>
        </div>

        {/* Inline Signature Modal */}
        {showSigModal && (
          <div className="fixed inset-0 z-[60] bg-black/75 flex items-end sm:items-center justify-center p-0 sm:p-4">
            <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-[#14171D] border border-white/15 p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-white">
                  {language === 'hi' ? 'हस्ताक्षर जोड़ें' : 'Add Signature'}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowSigModal(false)}
                  aria-label={t.close}
                  className="p-2 rounded-full hover:bg-white/10"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {savedSigs.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-xs text-white/60">{language === 'hi' ? 'सेव किए हस्ताक्षर:' : 'Saved signatures:'}</p>
                  <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
                    {savedSigs.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => {
                          setPlacedSig({dataUrl: s.dataUrl, x: 0.72, y: 0.84, w: 0.3});
                          setShowSigModal(false);
                        }}
                        className="shrink-0 bg-white rounded-xl p-2 h-14 border border-white/20"
                      >
                        <img src={s.dataUrl} alt={s.name} className="h-full w-auto object-contain" />
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="rounded-2xl bg-white overflow-hidden">
                <canvas
                  ref={sigPadRef}
                  width={420}
                  height={160}
                  onPointerDown={(e) => {
                    const c = sigPadRef.current;
                    if (!c) return;
                    const rect = c.getBoundingClientRect();
                    const ctx = c.getContext('2d');
                    if (!ctx) return;
                    e.currentTarget.setPointerCapture(e.pointerId);
                    sigDrawingRef.current = true;
                    sigHasInkRef.current = true;
                    ctx.strokeStyle = '#0F172A';
                    ctx.lineWidth = 3.2;
                    ctx.lineCap = 'round';
                    ctx.lineJoin = 'round';
                    ctx.beginPath();
                    ctx.moveTo(((e.clientX - rect.left) / rect.width) * c.width, ((e.clientY - rect.top) / rect.height) * c.height);
                  }}
                  onPointerMove={(e) => {
                    if (!sigDrawingRef.current || !sigPadRef.current) return;
                    const c = sigPadRef.current;
                    const rect = c.getBoundingClientRect();
                    const ctx = c.getContext('2d');
                    if (!ctx) return;
                    ctx.lineTo(((e.clientX - rect.left) / rect.width) * c.width, ((e.clientY - rect.top) / rect.height) * c.height);
                    ctx.stroke();
                  }}
                  onPointerUp={() => {
                    sigDrawingRef.current = false;
                  }}
                  className="w-full h-36 touch-none cursor-crosshair block"
                />
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={clearSigPad}
                  className="flex-1 min-h-[44px] rounded-xl bg-white/10 text-white text-sm font-semibold"
                >
                  {language === 'hi' ? 'साफ़ करें' : 'Clear'}
                </button>
                <button
                  type="button"
                  onClick={applyDrawnSignature}
                  className="flex-1 min-h-[44px] rounded-xl bg-[#10B981] text-white text-sm font-bold"
                >
                  {language === 'hi' ? 'पेज पर लगाएँ' : 'Place on Page'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Inline OCR ("To Text") Modal */}
        {showOcrModal && (
          <div className="fixed inset-0 z-[60] bg-black/75 flex items-end sm:items-center justify-center p-0 sm:p-4">
            <div className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl bg-[#14171D] border border-white/15 p-5 space-y-4 max-h-[85vh] flex flex-col">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-white">
                  {language === 'hi' ? 'स्कैन से निकाला गया टेक्स्ट (OCR)' : 'Extracted Text (OCR)'}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowOcrModal(false)}
                  aria-label={t.close}
                  className="p-2 rounded-full hover:bg-white/10"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {ocrLoading ? (
                <div className="py-10 flex flex-col items-center gap-3 text-white/80 text-sm">
                  <Loader2 className="w-7 h-7 animate-spin text-[#10B981]" />
                  <span>{language === 'hi' ? 'हिंदी + अंग्रेज़ी टेक्स्ट पढ़ा जा रहा है...' : 'Reading Hindi + English text...'}</span>
                </div>
              ) : (
                <>
                  <textarea
                    value={ocrText}
                    onChange={(e) => setOcrText(e.target.value)}
                    rows={10}
                    placeholder={language === 'hi' ? 'कोई टेक्स्ट नहीं मिला।' : 'No readable text detected.'}
                    className="w-full flex-1 rounded-2xl bg-[#0B0D11] border border-white/15 p-3.5 text-sm text-white leading-relaxed outline-none"
                  />
                  <button
                    type="button"
                    disabled={!ocrText.trim()}
                    onClick={async () => {
                      await navigator.clipboard.writeText(ocrText);
                      setOcrCopied(true);
                      window.setTimeout(() => setOcrCopied(false), 1800);
                    }}
                    className="w-full min-h-[46px] rounded-xl bg-[#10B981] text-white text-sm font-bold inline-flex items-center justify-center gap-2 disabled:opacity-40"
                  >
                    {ocrCopied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                    <span>{ocrCopied ? t.copied : t.copyText}</span>
                  </button>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    );
  }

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
            setEnhancedUrl(null);
            setSourceUrl(null);
            setStage('capture');
            setDocName(formatDefaultScanDocName());
          }}
        />
      ) : (
        <>
          {hiddenFileInputs}

          {/* Capture Bar */}
          {stage === 'capture' && !cameraActive && (
            <div className="rounded-2xl border border-[#EDE8FF] dark:border-[#2C2552] bg-white dark:bg-[#1B1636] p-6 text-center space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 flex items-center justify-center mx-auto">
                <Scan className="w-6 h-6" />
              </div>
              <p className="text-xs text-[#6B638C] dark:text-[#A69DC9] max-w-md mx-auto">
                {language === 'hi'
                  ? 'CamScanner जैसा अनुभव: No Shadow, Magic Color, लाइटन, ग्रेस्केल, मार्कअप, OCR टेक्स्ट और हस्ताक्षर — सब मुफ़्त!'
                  : 'Pro scan studio: No Shadow, Magic Color, Lighten, Grayscale, Markup, OCR To Text & Signature — all free!'}
              </p>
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

          <ProgressOverlay active={progress.active} progress={progress.value} message={progress.message} />

          {/* Multi-page Scan Queue */}
          {scannedPages.length > 0 && stage === 'capture' && (
            <div className="rounded-2xl border border-[#EDE8FF] dark:border-[#2C2552] bg-white dark:bg-[#1B1636] p-4 space-y-4">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="min-w-0 flex-1">
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                    {t.scanner.scannedPages} ({scannedPages.length})
                  </h2>
                  <input
                    type="text"
                    value={docName}
                    onChange={(e) => setDocName(e.target.value)}
                    aria-label={language === 'hi' ? 'PDF फ़ाइल का नाम' : 'PDF file name'}
                    className="mt-1 w-full max-w-xs text-xs font-semibold text-[#5B3DF5] dark:text-[#C4B5FD] bg-transparent border-b border-dashed border-[#C4B5FD] outline-none py-0.5"
                  />
                </div>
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
                    <img src={p.dataUrl} alt={`Scan ${idx + 1}`} className="w-full h-36 object-contain rounded bg-white" />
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
