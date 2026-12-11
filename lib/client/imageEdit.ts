export type AspectMode = '1:1' | '4:5' | 'original';

export type CropState = {
  scale: number;
  offsetX: number;
  offsetY: number;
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

export function aspectRatioValue(mode: AspectMode, imgW = 1, imgH = 1): number {
  if (mode === '1:1') return 1;
  if (mode === '4:5') return 4 / 5;
  const r = imgW / Math.max(1, imgH);
  // Clamp to IG-ish supported band ~1.91:1 .. 4:5
  return Math.min(1.91, Math.max(4 / 5, r));
}

export function aspectCss(mode: AspectMode, imgW = 1, imgH = 1): string {
  const r = aspectRatioValue(mode, imgW, imgH);
  return `${r} / 1`;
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

/** Cover-fit math for crop viewport. */
export function coverLayout(
  imgW: number,
  imgH: number,
  viewW: number,
  viewH: number,
  crop: CropState,
) {
  const base = Math.max(viewW / imgW, viewH / imgH);
  const scale = base * crop.scale;
  const drawW = imgW * scale;
  const drawH = imgH * scale;
  const minX = viewW - drawW;
  const minY = viewH - drawH;
  const x = clamp(crop.offsetX, minX, 0);
  const y = clamp(crop.offsetY, minY, 0);
  return { drawW, drawH, x, y, scale, minX, minY };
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
  const layout = coverLayout(imgW, imgH, viewW, viewH, crop);
  return {
    scale: Math.min(3, Math.max(1, crop.scale)),
    offsetX: clamp(crop.offsetX, layout.minX, 0),
    offsetY: clamp(crop.offsetY, layout.minY, 0),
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

/**
 * Rasterize the cropped+filtered image into a JPEG (or PNG) File.
 */
export async function exportEditedImage(opts: {
  image: HTMLImageElement;
  aspect: AspectMode;
  crop: CropState;
  edit: EditState;
  mimeType?: string;
  fileName?: string;
}): Promise<File> {
  const ratio = aspectRatioValue(opts.aspect, opts.image.naturalWidth, opts.image.naturalHeight);
  const rot = ((opts.edit.rotate % 360) + 360) % 360;
  const swapped = rot === 90 || rot === 270;
  const outW = 1080;
  const outH = Math.round(outW / ratio);
  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('편집을 적용하지 못했어요.');

  const layout = coverLayout(opts.image.naturalWidth, opts.image.naturalHeight, outW, outH, opts.crop);

  // Optional rotate around center of output
  ctx.save();
  if (rot !== 0) {
    ctx.translate(outW / 2, outH / 2);
    ctx.rotate((rot * Math.PI) / 180);
    // After rotate, draw into a temp oriented box; for 90/270 the cover layout still uses outW/outH
    // which matches portrait/square export — acceptable for MVP rotate.
    ctx.translate(swapped ? -outH / 2 : -outW / 2, swapped ? -outW / 2 : -outH / 2);
  }

  const strength = Math.min(1, Math.max(0, opts.edit.filterStrength));
  if (strength < 0.999 && opts.edit.filterId !== 'original') {
    // Draw adjusted original
    ctx.filter = adjustCss({ ...opts.edit, filterId: 'original' });
    ctx.drawImage(opts.image, layout.x, layout.y, layout.drawW, layout.drawH);
    ctx.filter = 'none';
    ctx.globalAlpha = strength;
    ctx.filter = filterCss({ ...opts.edit, filterStrength: 1 });
    ctx.drawImage(opts.image, layout.x, layout.y, layout.drawW, layout.drawH);
    ctx.globalAlpha = 1;
    ctx.filter = 'none';
  } else {
    ctx.filter = filterCss(opts.edit);
    ctx.drawImage(opts.image, layout.x, layout.y, layout.drawW, layout.drawH);
    ctx.filter = 'none';
  }
  ctx.restore();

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
