import sharp from 'sharp';

export const THUMB_WIDTHS = [128, 256, 640] as const;
export type ThumbWidth = (typeof THUMB_WIDTHS)[number];

const thumbCache = new Map<string, { bytes: Buffer; contentType: string }>();
const THUMB_CACHE_MAX = 200;

export function parseThumbWidth(raw: string | null): ThumbWidth | null {
  const n = Number(raw);
  if (n === 128 || n === 256 || n === 640) return n;
  return null;
}

export function isResizableImage(contentType: string): boolean {
  return contentType.startsWith('image/') && contentType !== 'image/gif';
}

export async function resizeAvatarBytes(
  bytes: Buffer,
  contentType: string,
): Promise<{ bytes: Buffer; contentType: string }> {
  if (contentType === 'image/gif') {
    const out = await sharp(bytes, { animated: false, failOn: 'none' })
      .rotate()
      .resize(256, 256, { fit: 'cover', withoutEnlargement: true })
      .webp({ quality: 82 })
      .toBuffer();
    return { bytes: out, contentType: 'image/webp' };
  }
  const out = await sharp(bytes, { failOn: 'none' })
    .rotate()
    .resize(256, 256, { fit: 'cover', withoutEnlargement: true })
    .webp({ quality: 82 })
    .toBuffer();
  return { bytes: out, contentType: 'image/webp' };
}

export async function resizeThumbBytes(
  cacheKey: string,
  bytes: Buffer,
  width: ThumbWidth,
): Promise<{ bytes: Buffer; contentType: string }> {
  const hit = thumbCache.get(cacheKey);
  if (hit) return hit;

  const out = await sharp(bytes, { failOn: 'none' })
    .rotate()
    .resize({ width, withoutEnlargement: true })
    .webp({ quality: width <= 256 ? 72 : 80 })
    .toBuffer();
  const value = { bytes: out, contentType: 'image/webp' };
  thumbCache.set(cacheKey, value);
  if (thumbCache.size > THUMB_CACHE_MAX) {
    const first = thumbCache.keys().next().value;
    if (first) thumbCache.delete(first);
  }
  return value;
}
