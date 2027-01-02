import React, {useEffect, useRef, useState} from 'react';
import {ArrowDown, ArrowLeft, ArrowUp, Check, Crop, Plus, RotateCcw, RotateCw, Trash2} from 'lucide-react';
import {PDFDocument} from 'pdf-lib';
import {useApp} from '../../context/AppContext';
import {canvasToBlob, formatBytes, loadImageElement, validateImageFile} from '../../lib/fileUtils';
import {FileDropzone} from '../common/FileDropzone';
import {ProgressOverlay} from '../common/ProgressOverlay';
import {ResultCard} from '../common/ResultCard';
import {ToolShell} from '../common/ToolShell';

interface ImageItem {
  id: string;
  file: File;
  previewUrl: string;
  rotation: number; // 0, 90, 180, 270
  crop: {top: number; bottom: number; left: number; right: number}; // percentages 0..40
}

type PageSizeOption = 'a4' | 'letter' | 'fit';
type MarginOption = 0 | 24 | 48;

export const ImageToPdfTool: React.FC = () => {
  const {t, language, addRecentFile} = useApp();
  const [items, setItems] = useState<ImageItem[]>([]);
  const [editingCropId, setEditingCropId] = useState<string | null>(null);
  const [pageSize, setPageSize] = useState<PageSizeOption>('a4');
  const [margin, setMargin] = useState<MarginOption>(24);
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [progress, setProgress] = useState({active: false, value: 0, message: ''});
  const [result, setResult] = useState<{blob: Blob; fileName: string; pageCount: number; originalSize: number} | null>(
    null,
  );
  const abortRef = useRef<AbortController | null>(null);
  const addInputRef = useRef<HTMLInputElement>(null);
  const itemsRef = useRef<ImageItem[]>([]);

  useEffect(() => {
    itemsRef.current = items;
  }, [items]);

  useEffect(() => {
    return () => {
      itemsRef.current.forEach((item) => URL.revokeObjectURL(item.previewUrl));
    };
  }, []);

  const handleAddFiles = (files: File[]) => {
    setError(null);
    setWarning(null);
    const validItems: ImageItem[] = [];
    for (const file of files) {
      const check = validateImageFile(file);
      if (!check.valid) {
        setError(t[check.errorKey as keyof typeof t] as string);
        continue;
      }
      if (check.warningKey) {
        setWarning(t[check.warningKey as keyof typeof t] as string);
      }
      validItems.push({
        id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        file,
        previewUrl: URL.createObjectURL(file),
        rotation: 0,
        crop: {top: 0, bottom: 0, left: 0, right: 0},
      });
    }
    if (validItems.length > 0) {
      setItems((prev) => [...prev, ...validItems]);
      setResult(null);
    }
  };

  const moveItem = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= items.length) return;
    setItems((prev) => {
      const next = [...prev];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  };

  const rotateItem = (id: string, delta: 90 | -90) => {
    setItems((prev) =>
      prev.map((item) => (item.id === id ? {...item, rotation: (item.rotation + delta + 360) % 360} : item)),
    );
  };

  const updateCrop = (id: string, edge: 'top' | 'bottom' | 'left' | 'right', value: number) => {
    setItems((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        const clamped = Math.max(0, Math.min(40, value));
        return {...item, crop: {...item.crop, [edge]: clamped}};
      }),
    );
  };

  const removeItem = (id: string) => {
    setItems((prev) => {
      const found = prev.find((i) => i.id === id);
      if (found) URL.revokeObjectURL(found.previewUrl);
      return prev.filter((i) => i.id !== id);
    });
    if (editingCropId === id) setEditingCropId(null);
  };

  const renderTransformedImageToJpeg = async (item: ImageItem): Promise<{bytes: Uint8Array; width: number; height: number}> => {
    const img = await loadImageElement(item.previewUrl);
    const sx = Math.round((img.naturalWidth * item.crop.left) / 100);
    const sy = Math.round((img.naturalHeight * item.crop.top) / 100);
    const sw = Math.max(1, Math.round(img.naturalWidth * (1 - (item.crop.left + item.crop.right) / 100)));
    const sh = Math.max(1, Math.round(img.naturalHeight * (1 - (item.crop.top + item.crop.bottom) / 100)));

    const rotated90 = item.rotation === 90 || item.rotation === 270;
    const outW = rotated90 ? sh : sw;
    const outH = rotated90 ? sw : sh;

    // Limit extreme dimensions so mobile canvas memory stays safe
    const maxDim = 2400;
    const scale = Math.min(1, maxDim / Math.max(outW, outH));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(outW * scale));
    canvas.height = Math.max(1, Math.round(outH * scale));
    const ctx = canvas.getContext('2d', {alpha: false});
    if (!ctx) throw new Error('Canvas unavailable');

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.rotate((item.rotation * Math.PI) / 180);
    const drawW = Math.round(sw * scale);
    const drawH = Math.round(sh * scale);
    ctx.drawImage(img, sx, sy, sw, sh, -drawW / 2, -drawH / 2, drawW, drawH);

    const blob = await canvasToBlob(canvas, 'image/jpeg', 0.92);
    const bytes = new Uint8Array(await blob.arrayBuffer());
    return {bytes, width: canvas.width, height: canvas.height};
  };

  const handleGenerate = async () => {
    if (items.length === 0) return;
    setError(null);
    const controller = new AbortController();
    abortRef.current = controller;
    setProgress({active: true, value: 5, message: t.processing});

    try {
      const pdfDoc = await PDFDocument.create();
      let totalInputSize = 0;

      for (let i = 0; i < items.length; i++) {
        if (controller.signal.aborted) throw new Error('CANCELLED');
        const item = items[i];
        totalInputSize += item.file.size;
        setProgress({
          active: true,
          value: Math.round(((i + 0.5) / items.length) * 85),
          message: `${t.processing} (${i + 1}/${items.length})`,
        });

        const {bytes, width, height} = await renderTransformedImageToJpeg(item);
        const embedded = await pdfDoc.embedJpg(bytes);

        let pageW: number;
        let pageH: number;
        if (pageSize === 'fit') {
          pageW = width * 0.75 + margin * 2;
          pageH = height * 0.75 + margin * 2;
        } else if (pageSize === 'letter') {
          const isLandscape = width > height;
          pageW = isLandscape ? 792 : 612;
          pageH = isLandscape ? 612 : 792;
        } else {
          // A4
          const isLandscape = width > height;
          pageW = isLandscape ? 841.89 : 595.28;
          pageH = isLandscape ? 595.28 : 841.89;
        }

        const page = pdfDoc.addPage([pageW, pageH]);
        const availW = Math.max(10, pageW - margin * 2);
        const availH = Math.max(10, pageH - margin * 2);
        const ratio = Math.min(availW / width, availH / height);
        const drawW = width * ratio;
        const drawH = height * ratio;
        const x = (pageW - drawW) / 2;
        const y = (pageH - drawH) / 2;

        page.drawImage(embedded, {x, y, width: drawW, height: drawH});
      }

      if (controller.signal.aborted) throw new Error('CANCELLED');
      setProgress({active: true, value: 95, message: t.processing});
      const pdfBytes = await pdfDoc.save();
      const blob = new Blob([new Uint8Array(pdfBytes)], {type: 'application/pdf'});
      const fileName = `PDFSmart_Images_${new Date().toISOString().slice(0, 10)}.pdf`;

      await addRecentFile({
        name: fileName,
        toolId: 'image-to-pdf',
        mimeType: 'application/pdf',
        size: blob.size,
        originalSize: totalInputSize,
        pageCount: items.length,
        blob,
      });

      setResult({blob, fileName, pageCount: items.length, originalSize: totalInputSize});
    } catch (err: unknown) {
      if ((err as Error)?.message === 'CANCELLED') {
        setError(t.errCancelled);
      } else {
        setError(t.errGeneric);
      }
    } finally {
      setProgress({active: false, value: 0, message: ''});
      abortRef.current = null;
    }
  };

  const resetAll = () => {
    items.forEach((item) => URL.revokeObjectURL(item.previewUrl));
    setItems([]);
    setResult(null);
    setError(null);
    setWarning(null);
    setEditingCropId(null);
  };

  const editingItem = items.find((i) => i.id === editingCropId) || null;

  if (editingItem && !result) {
    return (
      <div className="fixed inset-0 z-50 h-dvh bg-[#050608] text-white flex flex-col overflow-hidden">
        <header className="pt-safe px-3 h-14 flex items-center justify-between gap-2 shrink-0 bg-[#050608] border-b border-white/10">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setEditingCropId(null)}
              aria-label={t.back}
              className="min-h-[40px] min-w-[40px] rounded-full hover:bg-white/10 flex items-center justify-center shrink-0"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <h2 className="text-sm font-bold truncate">
              {t.img2pdf.crop}: {editingItem.file.name}
            </h2>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() =>
                setItems((prev) =>
                  prev.map((i) =>
                    i.id === editingItem.id ? {...i, crop: {top: 0, bottom: 0, left: 0, right: 0}} : i,
                  ),
                )
              }
              className="min-h-[36px] px-3 rounded-full border border-white/20 text-xs font-semibold text-white/90 hover:bg-white/10 whitespace-nowrap"
            >
              {language === 'hi' ? 'रीसेट' : 'Reset'}
            </button>
            <button
              type="button"
              onClick={() => setEditingCropId(null)}
              className="min-h-[36px] px-4 rounded-full bg-[#10B981] hover:bg-[#059669] text-white text-xs font-bold inline-flex items-center gap-1 whitespace-nowrap"
            >
              <Check className="w-3.5 h-3.5" />
              <span>{t.apply}</span>
            </button>
          </div>
        </header>

        <div className="flex-1 min-h-0 flex items-center justify-center p-4 overflow-hidden">
          <div
            className="relative inline-block overflow-hidden rounded-lg bg-black"
            style={{transform: `rotate(${editingItem.rotation}deg)`}}
          >
            <img
              src={editingItem.previewUrl}
              alt={editingItem.file.name}
              draggable={false}
              className="block max-w-[90vw] max-h-[calc(100dvh-230px)] w-auto h-auto object-contain select-none pointer-events-none"
            />
            <div
              className="absolute border-2 border-[#10B981] pointer-events-none"
              style={{
                top: `${editingItem.crop.top}%`,
                bottom: `${editingItem.crop.bottom}%`,
                left: `${editingItem.crop.left}%`,
                right: `${editingItem.crop.right}%`,
                boxShadow: '0 0 0 9999px rgba(0,0,0,0.6)',
              }}
            />
          </div>
        </div>

        <div className="pb-safe px-4 py-3 bg-[#0B0D11] border-t border-white/10 shrink-0">
          <div className="max-w-lg mx-auto grid grid-cols-2 gap-x-4 gap-y-2.5">
            {(
              [
                {key: 'top', label: t.img2pdf.cropTop},
                {key: 'bottom', label: t.img2pdf.cropBottom},
                {key: 'left', label: t.img2pdf.cropLeft},
                {key: 'right', label: t.img2pdf.cropRight},
              ] as const
            ).map((slider) => (
              <div key={slider.key} className="space-y-1">
                <div className="flex justify-between text-[11px] font-semibold text-white/80 tabular-nums">
                  <span>{slider.label}</span>
                  <span className="text-[#34D399]">{editingItem.crop[slider.key]}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={40}
                  value={editingItem.crop[slider.key]}
                  onChange={(e) => updateCrop(editingItem.id, slider.key, Number(e.target.value))}
                  className="w-full accent-[#10B981]"
                />
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <ToolShell toolId="image-to-pdf" error={error} warning={warning}>
      {result ? (
        <ResultCard
          fileName={result.fileName}
          blob={result.blob}
          pageCount={result.pageCount}
          onReset={resetAll}
        />
      ) : (
        <>
          {items.length === 0 ? (
            <FileDropzone
              accept="image/jpeg,image/png,image/webp,image/bmp"
              multiple
              allowCamera
              label={t.selectImages}
              onFilesSelected={handleAddFiles}
            />
          ) : (
            <>
              {/* Options Bar */}
              <div className="rounded-2xl border border-[#EDE8FF] dark:border-[#2C2552] bg-white dark:bg-[#1B1636] p-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-2">
                    {t.img2pdf.pageSize}
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        {id: 'a4', label: 'A4'},
                        {id: 'letter', label: 'Letter'},
                        {id: 'fit', label: t.img2pdf.fitImage},
                      ] as {id: PageSizeOption; label: string}[]
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setPageSize(opt.id)}
                        className={`min-h-[40px] px-2 rounded-xl text-xs font-semibold border transition whitespace-nowrap ${
                          pageSize === opt.id
                            ? 'bg-[#5B3DF5] text-white border-[#5B3DF5] shadow-sm shadow-[#5B3DF5]/25'
                            : 'border-[#EDE8FF] dark:border-slate-700 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-2">
                    {t.img2pdf.margin}
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        {val: 0, label: t.img2pdf.noMargin},
                        {val: 24, label: t.img2pdf.smallMargin},
                        {val: 48, label: t.img2pdf.mediumMargin},
                      ] as {val: MarginOption; label: string}[]
                    ).map((opt) => (
                      <button
                        key={opt.val}
                        type="button"
                        onClick={() => setMargin(opt.val)}
                        className={`min-h-[40px] px-2 rounded-xl text-xs font-semibold border transition whitespace-nowrap ${
                          margin === opt.val
                            ? 'bg-[#5B3DF5] text-white border-[#5B3DF5] shadow-sm shadow-[#5B3DF5]/25'
                            : 'border-[#EDE8FF] dark:border-slate-700 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Image List */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {items.map((item, idx) => {
                  const hasCrop =
                    item.crop.top > 0 || item.crop.bottom > 0 || item.crop.left > 0 || item.crop.right > 0;
                  return (
                  <div
                    key={item.id}
                    className="rounded-2xl border border-[#EDE8FF] dark:border-[#2C2552] bg-white dark:bg-[#1B1636] p-3 flex flex-col gap-3"
                  >
                    <div className="relative aspect-[4/3] rounded-xl bg-slate-100 dark:bg-slate-950 overflow-hidden flex items-center justify-center">
                      <img
                        src={item.previewUrl}
                        alt={item.file.name}
                        className="max-w-full max-h-full object-contain transition-transform"
                        style={{
                          transform: `rotate(${item.rotation}deg)`,
                          clipPath: hasCrop
                            ? `inset(${item.crop.top}% ${item.crop.right}% ${item.crop.bottom}% ${item.crop.left}%)`
                            : undefined,
                        }}
                      />
                      <span className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-slate-900/80 text-white text-xs font-bold tabular-nums">
                        {idx + 1}
                      </span>
                      {hasCrop && (
                        <span className="absolute top-2 right-2 px-2 py-0.5 rounded-md bg-[#10B981] text-white text-[10px] font-bold">
                          {language === 'hi' ? 'क्रॉप' : 'Cropped'}
                        </span>
                      )}
                    </div>

                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">{item.file.name}</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        {formatBytes(item.file.size)} · {item.rotation}°
                      </p>
                    </div>

                    <div className="flex items-center justify-between gap-1 pt-1 border-t border-slate-100 dark:border-[#2C2552]">
                      <div className="flex items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => moveItem(idx, -1)}
                          disabled={idx === 0}
                          aria-label={t.moveUp}
                          className="min-h-[40px] min-w-[36px] rounded-lg flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30"
                        >
                          <ArrowUp className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveItem(idx, 1)}
                          disabled={idx === items.length - 1}
                          aria-label={t.moveDown}
                          className="min-h-[40px] min-w-[36px] rounded-lg flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30"
                        >
                          <ArrowDown className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => rotateItem(item.id, -90)}
                          aria-label={t.rotateLeft}
                          className="min-h-[40px] min-w-[36px] rounded-lg flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <RotateCcw className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => rotateItem(item.id, 90)}
                          aria-label={t.rotateRight}
                          className="min-h-[40px] min-w-[36px] rounded-lg flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <RotateCw className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingCropId(editingCropId === item.id ? null : item.id)}
                          aria-label={t.img2pdf.crop}
                          className={`min-h-[40px] min-w-[36px] rounded-lg flex items-center justify-center ${
                            editingCropId === item.id
                              ? 'bg-[#EFEAFF] dark:bg-[#28204F] text-[#5B3DF5] dark:text-[#C4B5FD]'
                              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                          }`}
                        >
                          <Crop className="w-4 h-4" />
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => removeItem(item.id)}
                        aria-label={t.remove}
                        className="min-h-[40px] min-w-[36px] rounded-lg flex items-center justify-center text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                  );
                })}
              </div>

              <ProgressOverlay
                active={progress.active}
                progress={progress.value}
                message={progress.message}
                onCancel={() => abortRef.current?.abort()}
              />

              {/* Action Bar */}
              <div className="flex flex-wrap items-center gap-3">
                <input
                  ref={addInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/bmp"
                  multiple
                  onChange={(e) => {
                    if (e.target.files) handleAddFiles(Array.from(e.target.files));
                    e.target.value = '';
                  }}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={progress.active}
                  onClick={() => addInputRef.current?.click()}
                  className="min-h-[48px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#1B1636] text-slate-800 dark:text-slate-100 text-sm font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-2 whitespace-nowrap"
                >
                  <Plus className="w-4 h-4" />
                  <span>{t.addMore}</span>
                </button>

                <button
                  type="button"
                  disabled={progress.active}
                  onClick={resetAll}
                  className="min-h-[48px] px-4 rounded-xl text-slate-600 dark:text-slate-400 text-sm font-medium hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                >
                  {t.clearAll}
                </button>

                <button
                  type="button"
                  disabled={progress.active || items.length === 0}
                  onClick={() => {
                    void handleGenerate();
                  }}
                  className="flex-1 sm:flex-none sm:ml-auto min-h-[48px] px-6 rounded-xl bg-[#5B3DF5] text-white text-sm font-bold hover:bg-[#4F32E0] active:scale-[0.98] transition disabled:opacity-50 whitespace-nowrap"
                >
                  {t.img2pdf.generatePdf} ({items.length})
                </button>
              </div>
            </>
          )}
        </>
      )}
    </ToolShell>
  );
};
