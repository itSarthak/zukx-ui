export function isAspectMismatch(
  width: number,
  height: number,
  targetAspect: number,
  tolerance = 0.03,
): boolean {
  if (width <= 0 || height <= 0 || targetAspect <= 0) return false;
  const ratio = width / height;
  return Math.abs(ratio - targetAspect) / targetAspect > tolerance;
}

export function computeCoverSize(
  naturalWidth: number,
  naturalHeight: number,
  frameWidth: number,
  frameHeight: number,
  zoom: number,
) {
  const baseScale = Math.max(
    frameWidth / naturalWidth,
    frameHeight / naturalHeight,
  );
  const totalScale = baseScale * Math.max(1, zoom);
  return {
    width: naturalWidth * totalScale,
    height: naturalHeight * totalScale,
    totalScale,
  };
}

export function clampCropOffset(
  offsetX: number,
  offsetY: number,
  scaledWidth: number,
  scaledHeight: number,
  frameWidth: number,
  frameHeight: number,
) {
  const maxX = Math.max(0, (scaledWidth - frameWidth) / 2);
  const maxY = Math.max(0, (scaledHeight - frameHeight) / 2);
  return {
    x: Math.max(-maxX, Math.min(maxX, offsetX)),
    y: Math.max(-maxY, Math.min(maxY, offsetY)),
  };
}

export function computeSourceCropRect(
  naturalWidth: number,
  naturalHeight: number,
  frameWidth: number,
  frameHeight: number,
  zoom: number,
  offsetX: number,
  offsetY: number,
) {
  const { width, height, totalScale } = computeCoverSize(
    naturalWidth,
    naturalHeight,
    frameWidth,
    frameHeight,
    zoom,
  );
  const clamped = clampCropOffset(
    offsetX,
    offsetY,
    width,
    height,
    frameWidth,
    frameHeight,
  );
  const sx = Math.max(0, (width / 2 - frameWidth / 2 - clamped.x) / totalScale);
  const sy = Math.max(
    0,
    (height / 2 - frameHeight / 2 - clamped.y) / totalScale,
  );
  const sw = Math.min(naturalWidth - sx, frameWidth / totalScale);
  const sh = Math.min(naturalHeight - sy, frameHeight / totalScale);
  return { sx, sy, sw, sh };
}
