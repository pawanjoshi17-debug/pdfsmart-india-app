export type ScanFilterId = 'no_shadow' | 'original' | 'lighten' | 'magic_color' | 'grayscale' | 'bw';

export interface ScanFilterMeta {
  id: ScanFilterId;
  labelEn: string;
  labelHi: string;
  badge?: string;
}

export const SCAN_FILTERS: readonly ScanFilterMeta[] = [
  {id: 'no_shadow', labelEn: 'No Shadow', labelHi: 'छाया हटाएँ', badge: 'New'},
  {id: 'original', labelEn: 'Original', labelHi: 'मूल'},
  {id: 'lighten', labelEn: 'Lighten', labelHi: 'उजला'},
  {id: 'magic_color', labelEn: 'Magic Color', labelHi: 'मैजिक कलर'},
  {id: 'grayscale', labelEn: 'Grayscale', labelHi: 'ग्रेस्केल'},
  {id: 'bw', labelEn: 'B&W', labelHi: 'B&W'},
] as const;

export function formatDefaultScanDocName(now = new Date()): string {
  const dd = String(now.getDate()).padStart(2, '0');
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const yyyy = now.getFullYear();
  const hh = String(now.getHours()).padStart(2, '0');
  const min = String(now.getMinutes()).padStart(2, '0');
  return `New Doc ${dd}-${mm}-${yyyy} ${hh}.${min}`;
}

export function sanitizePdfBaseName(raw: string): string {
  const cleaned = raw
    .replace(/[\\/:*?"<>|\x00-\x1f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
  return cleaned || formatDefaultScanDocName();
}

/**
 * Estimates a smooth local paper-brightness field using block max luminance + separable box blur.
 * Using local max ensures dense printed text or handwritten lines don't darken the estimated background.
 */
function estimateBackgroundLuminance(src: Uint8ClampedArray, w: number, h: number): Float32Array {
  const block = Math.max(8, Math.round(Math.min(w, h) / 24));
  const gw = Math.max(2, Math.ceil(w / block));
  const gh = Math.max(2, Math.ceil(h / block));
  const grid = new Float32Array(gw * gh);

  for (let gy = 0; gy < gh; gy++) {
    const y0 = gy * block;
    const y1 = Math.min(h, y0 + block);
    for (let gx = 0; gx < gw; gx++) {
      const x0 = gx * block;
      const x1 = Math.min(w, x0 + block);
      let maxLum = 40;
      const step = Math.max(1, Math.floor(block / 6));
      for (let y = y0; y < y1; y += step) {
        for (let x = x0; x < x1; x += step) {
          const i = (y * w + x) * 4;
          const lum = 0.299 * src[i] + 0.587 * src[i + 1] + 0.114 * src[i + 2];
          if (lum > maxLum) maxLum = lum;
        }
      }
      grid[gy * gw + gx] = maxLum;
    }
  }

  // Smooth the coarse grid with a 3x3 box blur (2 passes) to eliminate block seams
  let cur = grid;
  for (let pass = 0; pass < 2; pass++) {
    const next = new Float32Array(gw * gh);
    for (let gy = 0; gy < gh; gy++) {
      for (let gx = 0; gx < gw; gx++) {
        let sum = 0;
        let cnt = 0;
        for (let dy = -1; dy <= 1; dy++) {
          const ny = gy + dy;
          if (ny < 0 || ny >= gh) continue;
          for (let dx = -1; dx <= 1; dx++) {
            const nx = gx + dx;
            if (nx < 0 || nx >= gw) continue;
            sum += cur[ny * gw + nx];
            cnt++;
          }
        }
        next[gy * gw + gx] = sum / Math.max(1, cnt);
      }
    }
    cur = next;
  }

  // Bilinearly sample back to full resolution
  const bg = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const fy = (y / Math.max(1, h - 1)) * (gh - 1);
    const y0 = Math.floor(fy);
    const y1 = Math.min(gh - 1, y0 + 1);
    const ty = fy - y0;
    for (let x = 0; x < w; x++) {
      const fx = (x / Math.max(1, w - 1)) * (gw - 1);
      const x0 = Math.floor(fx);
      const x1 = Math.min(gw - 1, x0 + 1);
      const tx = fx - x0;

      const v00 = cur[y0 * gw + x0];
      const v10 = cur[y0 * gw + x1];
      const v01 = cur[y1 * gw + x0];
      const v11 = cur[y1 * gw + x1];

      const top = v00 + (v10 - v00) * tx;
      const bot = v01 + (v11 - v01) * tx;
      bg[y * w + x] = Math.max(48, top + (bot - top) * ty);
    }
  }
  return bg;
}

function clamp255(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : v;
}

/**
 * Applies a CamScanner-style document enhancement filter onto a fresh canvas cloned from source.
 */
export function applyScanFilterToCanvas(
  sourceCanvas: HTMLCanvasElement,
  filter: ScanFilterId,
  targetCanvas?: HTMLCanvasElement,
): HTMLCanvasElement {
  const w = sourceCanvas.width;
  const h = sourceCanvas.height;
  const out = targetCanvas ?? document.createElement('canvas');
  out.width = w;
  out.height = h;
  const outCtx = out.getContext('2d');
  const srcCtx = sourceCanvas.getContext('2d');
  if (!outCtx || !srcCtx || w === 0 || h === 0) return out;

  if (filter === 'original') {
    outCtx.drawImage(sourceCanvas, 0, 0);
    return out;
  }

  const srcImg = srcCtx.getImageData(0, 0, w, h);
  const src = srcImg.data;
  const dstImg = outCtx.createImageData(w, h);
  const dst = dstImg.data;

  const bg = estimateBackgroundLuminance(src, w, h);

  for (let i = 0; i < w * h; i++) {
    const p = i * 4;
    const r = src[p];
    const g = src[p + 1];
    const b = src[p + 2];
    const paper = bg[i];

    // Normalize pixel against local paper brightness (flattens phone/hand shadows cleanly)
    const gain = 248 / paper;
    let nr = r * gain;
    let ng = g * gain;
    let nb = b * gain;

    if (filter === 'no_shadow') {
      dst[p] = clamp255(nr);
      dst[p + 1] = clamp255(ng);
      dst[p + 2] = clamp255(nb);
      dst[p + 3] = 255;
    } else if (filter === 'lighten') {
      dst[p] = clamp255((nr - 128) * 1.12 + 150);
      dst[p + 1] = clamp255((ng - 128) * 1.12 + 150);
      dst[p + 2] = clamp255((nb - 128) * 1.12 + 150);
      dst[p + 3] = 255;
    } else if (filter === 'magic_color') {
      // Whiten paper cleanly while sharpening black print and boosting blue/red handwritten ink
      const lum = 0.299 * nr + 0.587 * ng + 0.114 * nb;
      const chroma = Math.max(nr, ng, nb) - Math.min(nr, ng, nb);

      if (lum > 208 && chroma < 28) {
        dst[p] = 255;
        dst[p + 1] = 255;
        dst[p + 2] = 255;
      } else {
        // S-curve contrast boost
        let cR = (nr - 120) * 1.42 + 116;
        let cG = (ng - 120) * 1.42 + 116;
        let cB = (nb - 120) * 1.42 + 116;
        // Preserve vibrant blue/red/green handwritten ink
        if (chroma > 22) {
          const avg = (cR + cG + cB) / 3;
          cR = avg + (cR - avg) * 1.45;
          cG = avg + (cG - avg) * 1.45;
          cB = avg + (cB - avg) * 1.45;
        }
        dst[p] = clamp255(cR);
        dst[p + 1] = clamp255(cG);
        dst[p + 2] = clamp255(cB);
      }
      dst[p + 3] = 255;
    } else if (filter === 'grayscale') {
      const lum = 0.299 * nr + 0.587 * ng + 0.114 * nb;
      const outLum = lum > 212 ? 255 : clamp255((lum - 115) * 1.45 + 115);
      dst[p] = outLum;
      dst[p + 1] = outLum;
      dst[p + 2] = outLum;
      dst[p + 3] = 255;
    } else {
      // Adaptive B&W photocopy
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      const thresh = paper * 0.72;
      const outLum = lum > thresh ? 255 : clamp255((lum / Math.max(1, thresh)) * 90);
      dst[p] = outLum;
      dst[p + 1] = outLum;
      dst[p + 2] = outLum;
      dst[p + 3] = 255;
    }
  }

  outCtx.putImageData(dstImg, 0, 0);
  return out;
}
