export const MAX_SINGLE_FILE_BYTES = 100 * 1024 * 1024; // 100 MB safety cap for browser memory
export const LARGE_FILE_WARN_BYTES = 25 * 1024 * 1024; // 25 MB warning threshold

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(2)} MB`;
  return `${(mb / 1024).toFixed(2)} GB`;
}

export function formatDate(timestamp: number, lang: 'en' | 'hi'): string {
  try {
    return new Intl.DateTimeFormat(lang === 'hi' ? 'hi-IN' : 'en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(timestamp));
  } catch {
    return new Date(timestamp).toLocaleDateString();
  }
}

export async function validatePdfFile(file: File): Promise<{valid: boolean; errorKey?: string; warningKey?: string}> {
  if (file.size === 0) {
    return {valid: false, errorKey: 'errEmptyFile'};
  }
  if (file.size > MAX_SINGLE_FILE_BYTES) {
    return {valid: false, errorKey: 'errFileTooLarge'};
  }
  try {
    const headerBuf = await file.slice(0, 1024).arrayBuffer();
    const headerStr = new TextDecoder('latin1').decode(headerBuf);
    if (!headerStr.includes('%PDF-')) {
      return {valid: false, errorKey: 'errInvalidPdf'};
    }
  } catch {
    return {valid: false, errorKey: 'errReadFailed'};
  }
  if (file.size > LARGE_FILE_WARN_BYTES) {
    return {valid: true, warningKey: 'warnLargeFile'};
  }
  return {valid: true};
}

export function validateImageFile(file: File): {valid: boolean; errorKey?: string; warningKey?: string} {
  if (file.size === 0) {
    return {valid: false, errorKey: 'errEmptyFile'};
  }
  if (file.size > MAX_SINGLE_FILE_BYTES) {
    return {valid: false, errorKey: 'errFileTooLarge'};
  }
  const allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/bmp', 'image/gif'];
  const extOk = /\.(jpe?g|png|webp|bmp|gif)$/i.test(file.name);
  if (!allowed.includes(file.type) && !extOk) {
    return {valid: false, errorKey: 'errInvalidImage'};
  }
  if (file.size > LARGE_FILE_WARN_BYTES) {
    return {valid: true, warningKey: 'warnLargeFile'};
  }
  return {valid: true};
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export async function shareOrDownloadBlob(blob: Blob, filename: string): Promise<'shared' | 'downloaded' | 'cancelled'> {
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function' && typeof File !== 'undefined') {
    const file = new File([blob], filename, {type: blob.type || 'application/pdf'});
    const canShareFiles =
      typeof navigator.canShare === 'function' ? navigator.canShare({files: [file]}) : false;
    if (canShareFiles) {
      try {
        await navigator.share({
          files: [file],
          title: filename,
        });
        return 'shared';
      } catch (err) {
        if ((err as DOMException)?.name === 'AbortError') {
          return 'cancelled';
        }
      }
    }
  }
  downloadBlob(blob, filename);
  return 'downloaded';
}

export function stripExtension(filename: string): string {
  return filename.replace(/\.[^/.]+$/, '');
}

/**
 * Parses range strings like "1-3, 5, 7-9" into an array of groups of 1-based page indices.
 */
export function parsePageRangeGroups(input: string, maxPages: number): {groups: number[][]; error?: string} {
  const cleaned = input.trim();
  if (!cleaned) {
    return {groups: [], error: 'empty'};
  }
  const parts = cleaned
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);
  const groups: number[][] = [];

  for (const part of parts) {
    if (/^\d+$/.test(part)) {
      const page = Number(part);
      if (page < 1 || page > maxPages) {
        return {groups: [], error: `out_of_range:${page}`};
      }
      groups.push([page]);
    } else if (/^\d+\s*-\s*\d+$/.test(part)) {
      const [startStr, endStr] = part.split('-');
      const start = Number(startStr.trim());
      const end = Number(endStr.trim());
      if (start < 1 || end < 1 || start > maxPages || end > maxPages || start > end) {
        return {groups: [], error: `invalid_range:${part}`};
      }
      const pages: number[] = [];
      for (let i = start; i <= end; i++) pages.push(i);
      groups.push(pages);
    } else {
      return {groups: [], error: `invalid_syntax:${part}`};
    }
  }

  return {groups};
}

export function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to load image'));
    img.src = src;
  });
}

export function canvasToBlob(canvas: HTMLCanvasElement, mimeType = 'image/jpeg', quality = 0.9): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Failed to encode canvas image'));
      },
      mimeType,
      quality,
    );
  });
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Failed to read blob'));
    reader.readAsDataURL(blob);
  });
}
