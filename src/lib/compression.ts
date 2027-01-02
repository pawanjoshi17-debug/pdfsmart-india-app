export interface CompressionRung {
  scale: number;
  minQuality: number;
  maxQuality: number;
  initialQuality: number;
}

export const TARGET_KB_PRESETS = [50, 100, 200, 500] as const;
export const MIN_TARGET_KB = 15;
export const MAX_TARGET_KB = 20000;

/**
 * Ordered scale/quality rungs from crispest to smallest for hitting an exact PDF byte limit.
 */
export const COMPRESSION_RUNGS: readonly CompressionRung[] = [
  {scale: 1.5, minQuality: 0.62, maxQuality: 0.86, initialQuality: 0.78},
  {scale: 1.25, minQuality: 0.48, maxQuality: 0.72, initialQuality: 0.62},
  {scale: 1.0, minQuality: 0.34, maxQuality: 0.60, initialQuality: 0.48},
  {scale: 0.78, minQuality: 0.24, maxQuality: 0.46, initialQuality: 0.36},
  {scale: 0.6, minQuality: 0.16, maxQuality: 0.34, initialQuality: 0.25},
  {scale: 0.42, minQuality: 0.12, maxQuality: 0.24, initialQuality: 0.17},
] as const;

/**
 * Parses and validates a user-entered target size in KB.
 * Returns a rounded integer KB within [15, 20000], or null if invalid.
 */
export function parseTargetKb(raw: string): number | null {
  const cleaned = raw.trim();
  if (!cleaned) return null;
  const num = Number(cleaned);
  if (!Number.isFinite(num)) return null;
  const rounded = Math.round(num);
  if (rounded < MIN_TARGET_KB || rounded > MAX_TARGET_KB) return null;
  return rounded;
}

/**
 * Picks a sensible starting rung based on the target byte budget per page so
 * mobile browsers don't waste time trying obviously oversized render scales.
 */
export function selectStartRungIndex(targetBytes: number, pageCount: number): number {
  const bytesPerPage = targetBytes / Math.max(1, pageCount);
  if (bytesPerPage >= 180 * 1024) return 0;
  if (bytesPerPage >= 90 * 1024) return 1;
  if (bytesPerPage >= 45 * 1024) return 2;
  if (bytesPerPage >= 22 * 1024) return 3;
  if (bytesPerPage >= 12 * 1024) return 4;
  return 5;
}
