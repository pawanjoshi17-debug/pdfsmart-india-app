import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export type PdfLoadErrorKind = 'password_required' | 'incorrect_password' | 'corrupted' | 'unknown';

export class PdfLoadError extends Error {
  kind: PdfLoadErrorKind;
  constructor(kind: PdfLoadErrorKind, message: string) {
    super(message);
    this.kind = kind;
    this.name = 'PdfLoadError';
  }
}

export type LoadedPdfDocument = pdfjsLib.PDFDocumentProxy & {
  destroy: () => Promise<void>;
};

export async function loadPdfDocument(
  data: ArrayBuffer | Uint8Array,
  password?: string,
): Promise<LoadedPdfDocument> {
  // Always clone bytes so pdf.js worker transfer doesn't detach caller's buffer
  const copy = data instanceof Uint8Array ? new Uint8Array(data) : new Uint8Array(data.slice(0));
  const loadingTask = pdfjsLib.getDocument({
    data: copy,
    password: password || undefined,
  });

  try {
    const doc = (await loadingTask.promise) as LoadedPdfDocument;
    if (typeof doc.destroy !== 'function') {
      doc.destroy = () => loadingTask.destroy();
    }
    return doc;
  } catch (err: unknown) {
    const e = err as {name?: string; code?: number; message?: string};
    if (e?.name === 'PasswordException') {
      // PDF.js code 1 = NEED_PASSWORD, code 2 = INCORRECT_PASSWORD
      if (e.code === 2) {
        throw new PdfLoadError('incorrect_password', 'Incorrect password for this PDF.');
      }
      throw new PdfLoadError('password_required', 'This PDF is password protected.');
    }
    if (e?.name === 'InvalidPDFException' || e?.name === 'FormatError') {
      throw new PdfLoadError('corrupted', 'The PDF file appears corrupted or unsupported.');
    }
    throw new PdfLoadError('unknown', e?.message || 'Unable to read PDF document.');
  }
}

export async function renderPdfPageToCanvas(
  pdfDoc: pdfjsLib.PDFDocumentProxy,
  pageNumber: number,
  scale = 1.5,
  rotationDelta = 0,
): Promise<{canvas: HTMLCanvasElement; width: number; height: number}> {
  const page = await pdfDoc.getPage(pageNumber);
  const rotation = (page.rotate + rotationDelta + 360) % 360;
  const viewport = page.getViewport({scale, rotation});
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.floor(viewport.width));
  canvas.height = Math.max(1, Math.floor(viewport.height));
  const ctx = canvas.getContext('2d', {alpha: false});
  if (!ctx) {
    throw new Error('Canvas 2D context unavailable');
  }
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  await page.render({
    canvas,
    canvasContext: ctx,
    viewport,
  }).promise;

  page.cleanup();
  return {canvas, width: canvas.width, height: canvas.height};
}

export async function renderPdfPageToDataUrl(
  pdfDoc: pdfjsLib.PDFDocumentProxy,
  pageNumber: number,
  scale = 0.45,
  mimeType: 'image/jpeg' | 'image/png' = 'image/jpeg',
  quality = 0.82,
): Promise<string> {
  const {canvas} = await renderPdfPageToCanvas(pdfDoc, pageNumber, scale);
  return canvas.toDataURL(mimeType, quality);
}

export interface ExtractedPdfPage {
  pageNumber: number;
  text: string;
  charCount: number;
}

/**
 * Extracts text page-by-page while reconstructing visual rows (important for tables, invoices, and dates)
 * by grouping PDF.js text items using their vertical Y baseline coordinate.
 */
export async function extractPdfPages(
  pdfDoc: pdfjsLib.PDFDocumentProxy,
  maxPages = 100,
  onProgress?: (current: number, total: number) => void,
): Promise<ExtractedPdfPage[]> {
  const limit = Math.min(pdfDoc.numPages, maxPages);
  const pages: ExtractedPdfPage[] = [];

  for (let p = 1; p <= limit; p++) {
    onProgress?.(p, limit);
    const page = await pdfDoc.getPage(p);
    const content = await page.getTextContent();

    type PositionedItem = {str: string; x: number; y: number; width: number};
    const items: PositionedItem[] = [];
    for (const raw of content.items) {
      if ('str' in raw && typeof raw.str === 'string' && raw.str.length > 0) {
        const transform = Array.isArray(raw.transform) ? raw.transform : [1, 0, 0, 1, 0, 0];
        const rawWidth = 'width' in raw && typeof raw.width === 'number' && raw.width > 0 ? raw.width : raw.str.length * 4.5;
        items.push({
          str: raw.str,
          x: Number(transform[4]) || 0,
          y: Number(transform[5]) || 0,
          width: rawWidth,
        });
      }
    }

    // Group items into visual lines (tolerance ~3.5pt vertically), top-to-bottom, left-to-right
    const rows: {y: number; parts: PositionedItem[]}[] = [];
    for (const item of items) {
      const existing = rows.find((r) => Math.abs(r.y - item.y) <= 3.5);
      if (existing) {
        existing.parts.push(item);
      } else {
        rows.push({y: item.y, parts: [item]});
      }
    }

    rows.sort((a, b) => b.y - a.y);

    const lines = rows
      .map((row) => {
        row.parts.sort((a, b) => a.x - b.x);
        let line = '';
        let prevX: number | null = null;
        for (const part of row.parts) {
          const piece = part.str;
          if (!piece) continue;
          if (prevX !== null) {
            const gap = part.x - prevX;
            if (gap > 22 && line && !line.endsWith(' | ')) {
              line += ' | ';
            } else if (gap > 1.5 && line && !line.endsWith(' ') && !piece.startsWith(' ')) {
              line += ' ';
            }
          }
          line += piece;
          prevX = part.x + part.width;
        }
        return line.replace(/[ \t]{2,}/g, ' ').trim();
      })
      .filter(Boolean);

    const pageText = lines.join('\n').trim();
    pages.push({
      pageNumber: p,
      text: pageText,
      charCount: pageText.length,
    });
    page.cleanup();
  }

  return pages;
}

export async function extractPdfText(
  pdfDoc: pdfjsLib.PDFDocumentProxy,
  maxPages = 25,
): Promise<{text: string; scannedPages: number}> {
  const pages = await extractPdfPages(pdfDoc, maxPages);
  const chunks = pages.filter((p) => p.text).map((p) => `[Page ${p.pageNumber}]\n${p.text}`);
  return {text: chunks.join('\n\n'), scannedPages: pages.length};
}

export {getVisualPageSize, visualRectToPdfDraw} from './pdfGeometry';

export {pdfjsLib};
