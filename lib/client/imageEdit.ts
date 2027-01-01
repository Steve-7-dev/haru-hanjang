export type AspectMode = '1:1' | '4:5' | 'original';

/** Feed, profile, and caption thumbs all render square, so crop locks to 1:1. */
export const FEED_CROP_RATIO = 1;

export type CropState = {
  /** Multiplier vs cover-fit of the rotated photo. 1 = cover; min = full photo fits. */
  scale: number;
  /** Image-center offset from the frame center, in view pixels. */
  offsetX: number;
  offsetY: number;
  /** Degrees, including free two-finger rotate. */
  rotate: number;
  viewW?: number;
  viewH?: number;
};

export const DEFAULT_CROP: CropState = {
  scale: 1,
  offsetX: 0,
  offsetY: 0,
  rotate: 0,
};

export type EditState = {
  filterId: string;
  filterStrength: number; // 0..1
  brightness: number; // ~0.7..1.3
  contrast: number; // ~0.7..1.3
  saturation: number; // ~0.5..1.5
  warmth: number; // -1..1 (cool..warm)
  structure: number; // 0..1 → contrast+sharpen feel
  vignette: number; // 0..1
  rotate: number; // 0 | 90 | 180 | 270
};

export const FILTERS: { id: string; label: string; css: string }[] = [
  { id: 'original', label: '원본', css: 'none' },
  { id: 'vivid', label: '선명', css: 'saturate(1.35) contrast(1.08)' },
  { id: 'warm', label: '따뜻', css: 'sepia(0.28) saturate(1.12) brightness(1.03)' },
  { id: 'cool', label: '시원', css: 'saturate(0.95) hue-rotate(14deg) brightness(1.02)' },
  { id: 'mono', label: '흑백', css: 'grayscale(1) contrast(1.05)' },
  { id: 'pastel', label: '파스텔', css: 'saturate(0.82) brightness(1.08) contrast(0.94)' },
];

export const DEFAULT_EDIT: EditState = {
  filterId: 'original',
  filterStrength: 1,
  brightness: 1,
  contrast: 1,
  saturation: 1,
  warmth: 0,
  structure: 0,
  vignette: 0,
  rotate: 0,
};

export function aspectRatioValue(_mode?: AspectMode, _imgW = 1, _imgH = 1): number {
  return FEED_CROP_RATIO;
}

export function aspectCss(_mode?: AspectMode, _imgW = 1, _imgH = 1): string {
  return `${FEED_CROP_RATIO} / 1`;
}

export function normalizeRotate(deg: number): number {
  if (!Number.isFinite(deg)) return 0;
  const wrapped = ((((deg % 360) + 540) % 360) - 180);
  return wrapped === -180 ? 180 : wrapped;
}

function mixFilterCss(base: string, strength: number): string {
  if (base === 'none' || strength >= 0.999) return base;
  if (strength <= 0.001) return 'none';
  // Approximate partial strength by blending toward identity via reduced amplitudes is hard in CSS;
  // use opacity-style approach: apply filter at full then we bake strength in export via dual draw.
  return base;
}

export function adjustCss(edit: EditState): string {
  const warmthSepia = Math.max(0, edit.warmth) * 0.35;
  const coolHue = Math.max(0, -edit.warmth) * 18;
  const structureContrast = 1 + edit.structure * 0.18;
  const parts = [
    `brightness(${edit.brightness})`,
    `contrast(${edit.contrast * structureContrast})`,
    `saturate(${edit.saturation})`,
    warmthSepia > 0.001 ? `sepia(${warmthSepia})` : '',
    coolHue > 0.1 ? `hue-rotate(${coolHue}deg)` : '',
  ].filter(Boolean);
  return parts.join(' ');
}

export function filterCss(edit: EditState, opts?: { compareOriginal?: boolean }): string {
  if (opts?.compareOriginal) return 'none';
  const base = FILTERS.find((f) => f.id === edit.filterId)?.css ?? 'none';
  const filtered = mixFilterCss(base, edit.filterStrength);
  const adjust = adjustCss(edit);
  if (filtered === 'none') return adjust;
  return `${adjust} ${filtered}`;
}

export function loadImageFromFile(file: File): Promise<{ image: HTMLImageElement; objectUrl: string }> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => resolve({ image, objectUrl });
    image.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('이미지를 불러오지 못했어요.'));
    };
    image.src = objectUrl;
  });
}

export function loadImageFromUrl(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('이미지를 불러오지 못했어요.'));
    img.src = src;
  });
}

export function rotatedAabb(w: number, h: number, deg: number) {
  const r = (normalizeRotate(deg) * Math.PI) / 180;
  const c = Math.abs(Math.cos(r));
  const s = Math.abs(Math.sin(r));
  return { w: w * c + h * s, h: w * s + h * c };
}

export function coverBaseScale(
  imgW: number,
  imgH: number,
  viewW: number,
  viewH: number,
  rotate = 0,
): number {
  const box = rotatedAabb(imgW, imgH, rotate);
  return Math.max(viewW / Math.max(1, box.w), viewH / Math.max(1, box.h));
}

export function containBaseScale(
  imgW: number,
  imgH: number,
  viewW: number,
  viewH: number,
  rotate = 0,
): number {
  const box = rotatedAabb(imgW, imgH, rotate);
  return Math.min(viewW / Math.max(1, box.w), viewH / Math.max(1, box.h));
}

/** Smallest relative scale that still fits the whole rotated photo in the frame. */
export function minCropScale(
  imgW: number,
  imgH: number,
  viewW: number,
  viewH: number,
  rotate = 0,
): number {
  const cover = coverBaseScale(imgW, imgH, viewW, viewH, rotate);
  const contain = containBaseScale(imgW, imgH, viewW, viewH, rotate);
  return Math.min(1, contain / Math.max(cover, 1e-6));
}

export type CropLayout = {
  drawW: number;
  drawH: number;
  cx: number;
  cy: number;
  rotate: number;
  aabbW: number;
  aabbH: number;
  absScale: number;
};

/** Cover/contain layout with free rotation. Offsets are center-relative view pixels. */
export function cropLayout(
  imgW: number,
  imgH: number,
  viewW: number,
  viewH: number,
  crop: CropState,
): CropLayout {
  const rotate = normalizeRotate(crop.rotate || 0);
  const absScale = coverBaseScale(imgW, imgH, viewW, viewH, rotate) * crop.scale;
  const drawW = imgW * absScale;
  const drawH = imgH * absScale;
  const aabb = rotatedAabb(drawW, drawH, rotate);
  return {
    drawW,
    drawH,
    cx: viewW / 2 + crop.offsetX,
    cy: viewH / 2 + crop.offsetY,
    rotate,
    aabbW: aabb.w,
    aabbH: aabb.h,
    absScale,
  };
}

/** @deprecated Use cropLayout. Kept so older call sites still typecheck during the crop rewrite. */
export function coverLayout(
  imgW: number,
  imgH: number,
  viewW: number,
  viewH: number,
  crop: CropState,
) {
  const layout = cropLayout(imgW, imgH, viewW, viewH, crop);
  return {
    drawW: layout.drawW,
    drawH: layout.drawH,
    x: layout.cx - layout.drawW / 2,
    y: layout.cy - layout.drawH / 2,
    scale: layout.absScale,
    minX: viewW / 2 - layout.aabbW / 2,
    minY: viewH / 2 - layout.aabbH / 2,
  };
}

function clamp(n: number, min: number, max: number) {
  return Math.min(max, Math.max(min, n));
}

/** Public clamp for edit sliders / numeric entry. */
export function clampNumber(n: number, min: number, max: number): number {
  if (!Number.isFinite(n)) return min;
  return clamp(n, min, max);
}

/** Snap to step grid within [min, max]. */
export function snapToStep(n: number, min: number, max: number, step: number): number {
  const clamped = clampNumber(n, min, max);
  if (!(step > 0)) return clamped;
  const steps = Math.round((clamped - min) / step);
  const snapped = min + steps * step;
  // Avoid binary float residue (e.g. 1.2999999999999998 for 1.3).
  const decimals = step < 1 ? Math.min(6, Math.max(0, Math.ceil(-Math.log10(step)))) : 0;
  const rounded = Number(snapped.toFixed(decimals));
  return clampNumber(rounded, min, max);
}

/** Format a slider value for the numeric field (trim trailing zeros). */
export function formatEditNumber(n: number, step: number): string {
  if (!Number.isFinite(n)) return '0';
  const decimals = step > 0 && step < 1 ? Math.min(4, Math.max(0, Math.ceil(-Math.log10(step)))) : 0;
  const fixed = n.toFixed(decimals);
  if (decimals === 0) return fixed;
  return fixed.replace(/\.?0+$/, '') || '0';
}

/**
 * Parse user-typed text into a clamped, stepped number.
 * Empty / incomplete input returns `null` so the field can stay editable mid-type.
 */
export function parseEditNumber(
  raw: string,
  min: number,
  max: number,
  step: number,
): number | null {
  const trimmed = raw.trim();
  if (trimmed === '' || trimmed === '-' || trimmed === '.' || trimmed === '-.') return null;
  const n = Number(trimmed);
  if (!Number.isFinite(n)) return null;
  return snapToStep(n, min, max, step);
}

/** Split-compare position 0..100 (left = original, right = edited). */
export function clampSplitPercent(n: number): number {
  return clampNumber(n, 0, 100);
}

export function clampCrop(
  imgW: number,
  imgH: number,
  viewW: number,
  viewH: number,
  crop: CropState,
): CropState {
  const rotate = normalizeRotate(crop.rotate || 0);
  const minScale = minCropScale(imgW, imgH, viewW, viewH, rotate);
  const scale = clamp(Number.isFinite(crop.scale) ? crop.scale : 1, minScale, 3);
  const layout = cropLayout(imgW, imgH, viewW, viewH, { ...crop, scale, rotate });
  const maxX = Math.abs(layout.aabbW - viewW) / 2;
  const maxY = Math.abs(layout.aabbH - viewH) / 2;
  return {
    scale,
    offsetX: clamp(Number.isFinite(crop.offsetX) ? crop.offsetX : 0, -maxX, maxX),
    offsetY: clamp(Number.isFinite(crop.offsetY) ? crop.offsetY : 0, -maxY, maxY),
    rotate,
    viewW,
    viewH,
  };
}

function drawVignette(ctx: CanvasRenderingContext2D, w: number, h: number, amount: number) {
  if (amount <= 0.001) return;
  const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.25, w / 2, h / 2, Math.max(w, h) * 0.72);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, `rgba(0,0,0,${0.55 * amount})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}

function drawCoverBackground(
  ctx: CanvasRenderingContext2D,
  image: HTMLImageElement,
  outW: number,
  outH: number,
) {
  ctx.fillStyle = '#141414';
  ctx.fillRect(0, 0, outW, outH);
  const imgW = image.naturalWidth;
  const imgH = image.naturalHeight;
  const bgScale = Math.max(outW / imgW, outH / imgH) * 1.18;
  const bgW = imgW * bgScale;
  const bgH = imgH * bgScale;
  ctx.save();
  ctx.filter = 'blur(28px) brightness(0.52)';
  ctx.drawImage(image, (outW - bgW) / 2, (outH - bgH) / 2, bgW, bgH);
  ctx.restore();
}

function drawCroppedPhoto(
  ctx: CanvasRenderingContext2D,
  image: HTMLImageElement,
  layout: CropLayout,
  k: number,
  edit: EditState,
) {
  const drawW = layout.drawW * k;
  const drawH = layout.drawH * k;
  ctx.save();
  ctx.translate(layout.cx * k, layout.cy * k);
  ctx.rotate((layout.rotate * Math.PI) / 180);
  const strength = Math.min(1, Math.max(0, edit.filterStrength));
  if (strength < 0.999 && edit.filterId !== 'original') {
    ctx.filter = adjustCss({ ...edit, filterId: 'original' });
    ctx.drawImage(image, -drawW / 2, -drawH / 2, drawW, drawH);
    ctx.filter = 'none';
    ctx.globalAlpha = strength;
    ctx.filter = filterCss({ ...edit, filterStrength: 1 });
    ctx.drawImage(image, -drawW / 2, -drawH / 2, drawW, drawH);
    ctx.globalAlpha = 1;
    ctx.filter = 'none';
  } else {
    ctx.filter = filterCss(edit);
    ctx.drawImage(image, -drawW / 2, -drawH / 2, drawW, drawH);
    ctx.filter = 'none';
  }
  ctx.restore();
}

/**
 * Rasterize the cropped+filtered image into a JPEG (or PNG) File.
 * Shrink, rotation, letterbox fill, and filters bake exactly as the crop preview.
 */
export async function exportEditedImage(opts: {
  image: HTMLImageElement;
  aspect?: AspectMode;
  crop: CropState;
  edit: EditState;
  mimeType?: string;
  fileName?: string;
}): Promise<File> {
  const outW = 1080;
  const outH = Math.round(outW / FEED_CROP_RATIO);
  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('편집을 적용하지 못했어요.');

  const viewW = opts.crop.viewW && opts.crop.viewW > 1 ? opts.crop.viewW : outW;
  const viewH = opts.crop.viewH && opts.crop.viewH > 1 ? opts.crop.viewH : outH;
  const crop = clampCrop(opts.image.naturalWidth, opts.image.naturalHeight, viewW, viewH, opts.crop);
  const layout = cropLayout(opts.image.naturalWidth, opts.image.naturalHeight, viewW, viewH, crop);
  const k = outW / viewW;

  drawCoverBackground(ctx, opts.image, outW, outH);
  drawCroppedPhoto(ctx, opts.image, layout, k, opts.edit);
  drawVignette(ctx, outW, outH, opts.edit.vignette);

  const type = opts.mimeType && opts.mimeType !== 'image/gif' ? opts.mimeType : 'image/jpeg';
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), type === 'image/png' ? 'image/png' : 'image/jpeg', 0.92),
  );
  if (!blob) throw new Error('이미지 저장에 실패했어요.');
  const name = opts.fileName?.replace(/\.\w+$/, '') || 'haru';
  const ext = type === 'image/png' ? 'png' : 'jpg';
  return new File([blob], `${name}.${ext}`, { type: type === 'image/png' ? 'image/png' : 'image/jpeg' });
}
