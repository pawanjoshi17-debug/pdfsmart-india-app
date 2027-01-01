/**
 * Pure PDF page geometry helpers (rotation-safe coordinate mapping).
 * Extracted from pdfjs.ts so they work in unit tests without DOM/worker imports.
 */
export function getVisualPageSize(page: {
  getSize: () => {width: number; height: number};
  getRotation: () => {angle: number};
}): {width: number; height: number; rotation: number} {
  const {width, height} = page.getSize();
  const rotation = ((page.getRotation().angle % 360) + 360) % 360;
  if (rotation === 90 || rotation === 270) {
    return {width: height, height: width, rotation};
  }
  return {width, height, rotation};
}

/**
 * Maps a rectangle in visual display coordinates (origin bottom-left of the rotated page)
 * into pdf-lib's unrotated MediaBox drawImage options so overlays align on rotated PDFs.
 *
 * pdf-lib rotates counter-clockwise around the image's bottom-left anchor (x, y).
 */
export function visualRectToPdfDraw(
  rect: {x: number; y: number; width: number; height: number},
  pageSize: {width: number; height: number},
  rotationAngle: number,
): {x: number; y: number; width: number; height: number; rotateDeg: number} {
  const rot = ((rotationAngle % 360) + 360) % 360;
  const {width: rawW, height: rawH} = pageSize;
  if (rot === 90) {
    // 90° CW page rotation: visual (vx, vy) -> raw (rawW - vy, vx); visual +x -> raw +y (rotate +90° CCW)
    return {
      x: rawW - rect.y,
      y: rect.x,
      width: rect.width,
      height: rect.height,
      rotateDeg: 90,
    };
  }
  if (rot === 180) {
    // 180° rotation: visual (vx, vy) -> raw (rawW - vx, rawH - vy)
    return {
      x: rawW - rect.x,
      y: rawH - rect.y,
      width: rect.width,
      height: rect.height,
      rotateDeg: 180,
    };
  }
  if (rot === 270) {
    // 270° CW (90° CCW) rotation: visual (vx, vy) -> raw (vy, rawH - vx); visual +x -> raw -y (rotate -90° CCW)
    return {
      x: rect.y,
      y: rawH - rect.x,
      width: rect.width,
      height: rect.height,
      rotateDeg: -90,
    };
  }
  return {
    x: rect.x,
    y: rect.y,
    width: rect.width,
    height: rect.height,
    rotateDeg: 0,
  };
}
