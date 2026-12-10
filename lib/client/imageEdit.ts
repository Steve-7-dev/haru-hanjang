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
 * Rasterize the cropped+filtered image into a JPEG File under maxBytes.
 */
export async function exportEditedImage(opts: {
  image: HTMLImageElement;
  aspect: AspectMode;
  crop: CropState;
  edit: EditState;
  maxBytes: number;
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
  let quality = 0.92;
  let blob: Blob | null = null;
  for (let i = 0; i < 8; i += 1) {
    blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), type === 'image/png' ? 'image/png' : 'image/jpeg', quality),
    );
    if (!blob) break;
    if (blob.size <= opts.maxBytes) break;
    quality -= 0.1;
  }
  if (!blob) throw new Error('이미지 저장에 실패했어요.');
  if (blob.size > opts.maxBytes) {
    throw new Error('이미지 크기는 4MB 이하여야 해요.');
  }
  const name = opts.fileName?.replace(/\.\w+$/, '') || 'haru';
  const ext = type === 'image/png' ? 'png' : 'jpg';
  return new File([blob], `${name}.${ext}`, { type: type === 'image/png' ? 'image/png' : 'image/jpeg' });
}
