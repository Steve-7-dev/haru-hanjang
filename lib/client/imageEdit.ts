export type AspectMode = '1:1' | '4:5';

export type CropState = {
  scale: number;
  offsetX: number;
  offsetY: number;
};

export type EditState = {
  filterId: string;
  brightness: number;
};

export const FILTERS: { id: string; label: string; css: string }[] = [
  { id: 'original', label: '원본', css: 'none' },
  { id: 'vivid', label: '선명', css: 'saturate(1.35) contrast(1.08)' },
  { id: 'warm', label: '따뜻', css: 'sepia(0.22) saturate(1.15) brightness(1.03)' },
  { id: 'cool', label: '시원', css: 'saturate(0.95) hue-rotate(12deg) brightness(1.02)' },
  { id: 'mono', label: '흑백', css: 'grayscale(1) contrast(1.05)' },
  { id: 'pastel', label: '파스텔', css: 'saturate(0.85) brightness(1.08) contrast(0.95)' },
];

export function aspectRatioValue(mode: AspectMode): number {
  return mode === '1:1' ? 1 : 4 / 5;
}

export function filterCss(edit: EditState): string {
  const base = FILTERS.find((f) => f.id === edit.filterId)?.css ?? 'none';
  const bright = `brightness(${edit.brightness})`;
  if (base === 'none') return bright;
  return `${bright} ${base}`;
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

export function clampCrop(imgW: number, imgH: number, viewW: number, viewH: number, crop: CropState): CropState {
  const layout = coverLayout(imgW, imgH, viewW, viewH, crop);
  return {
    scale: Math.min(3, Math.max(1, crop.scale)),
    offsetX: clamp(crop.offsetX, layout.minX, 0),
    offsetY: clamp(crop.offsetY, layout.minY, 0),
  };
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
  const ratio = aspectRatioValue(opts.aspect);
  const outW = 1080;
  const outH = Math.round(outW / ratio);
  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('편집을 적용하지 못했어요.');

  const layout = coverLayout(opts.image.naturalWidth, opts.image.naturalHeight, outW, outH, opts.crop);
  ctx.filter = filterCss(opts.edit);
  ctx.drawImage(opts.image, layout.x, layout.y, layout.drawW, layout.drawH);
  ctx.filter = 'none';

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
