import type { PhotoMeta } from '@/lib/captionSuggest';

/** Read cheap photo facts in the browser. Does not upload the image. */
export async function photoMetaFromFile(file: File | null): Promise<PhotoMeta | undefined> {
  if (!file) return undefined;
  const takenAt = await readTakenAt(file);
  const size = await imageSize(file);
  return {
    fileName: file.name,
    mimeType: file.type || undefined,
    byteSize: file.size,
    width: size?.width,
    height: size?.height,
    takenAt: takenAt ?? new Date(file.lastModified).toISOString(),
  };
}

async function imageSize(file: File): Promise<{ width: number; height: number } | null> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('image'));
      img.src = url;
    });
    if (!img.naturalWidth || !img.naturalHeight) return null;
    return { width: img.naturalWidth, height: img.naturalHeight };
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function readTakenAt(file: File): Promise<string | undefined> {
  if (!/jpe?g$/i.test(file.type) && !/\.jpe?g$/i.test(file.name)) return undefined;
  const head = new Uint8Array(await file.slice(0, 128 * 1024).arrayBuffer());
  const raw = readJpegDateTime(head);
  if (!raw) return undefined;
  const match = raw.match(/^(\d{4}):(\d{2}):(\d{2}) (\d{2}):(\d{2}):(\d{2})/);
  if (!match) return undefined;
  const [, year, month, day, hour, minute, second] = match;
  return `${year}-${month}-${day}T${hour}:${minute}:${second}`;
}

/** EXIF DateTimeOriginal / DateTime, or null when the header is absent. */
export function readJpegDateTime(buf: Uint8Array): string | null {
  if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) return null;
  let offset = 2;
  while (offset + 4 < buf.length) {
    if (buf[offset] !== 0xff) return null;
    const marker = buf[offset + 1];
    if (marker === 0xda || marker === 0xd9) return null;
    const size = (buf[offset + 2] << 8) | buf[offset + 3];
    if (size < 2 || offset + 2 + size > buf.length) return null;
    if (marker === 0xe1) {
      const start = offset + 4;
      if (
        buf[start] === 0x45 &&
        buf[start + 1] === 0x78 &&
        buf[start + 2] === 0x69 &&
        buf[start + 3] === 0x66 &&
        buf[start + 4] === 0 &&
        buf[start + 5] === 0
      ) {
        return readExifDate(buf, start + 6);
      }
    }
    offset += 2 + size;
  }
  return null;
}

function readExifDate(buf: Uint8Array, tiff: number): string | null {
  if (tiff + 8 > buf.length) return null;
  const le = buf[tiff] === 0x49;
  if (!le && buf[tiff] !== 0x4d) return null;
  const ifd0 = tiff + u32(buf, tiff + 4, le);
  const fromZero = scanIfd(buf, ifd0, le, tiff, true);
  return fromZero;
}

function scanIfd(
  buf: Uint8Array,
  ifd: number,
  le: boolean,
  tiff: number,
  followExif: boolean,
): string | null {
  if (ifd < 0 || ifd + 2 > buf.length) return null;
  const count = Math.min(u16(buf, ifd, le), 64);
  let exifPointer = 0;
  let dateTime = '';
  for (let i = 0; i < count; i += 1) {
    const entry = ifd + 2 + i * 12;
    if (entry + 12 > buf.length) break;
    const tag = u16(buf, entry, le);
    const type = u16(buf, entry + 2, le);
    const n = u32(buf, entry + 4, le);
    if (tag === 0x8769 && followExif) exifPointer = tiff + u32(buf, entry + 8, le);
    if ((tag === 0x9003 || tag === 0x0132) && type === 2 && n >= 19) {
      const valueAt = n <= 4 ? entry + 8 : tiff + u32(buf, entry + 8, le);
      const text = ascii(buf, valueAt, Math.min(n, 32));
      if (/^\d{4}:\d{2}:\d{2} /.test(text) && (tag === 0x9003 || !dateTime)) dateTime = text;
    }
  }
  if (dateTime && dateTime.startsWith('2') && !followExif) return dateTime;
  if (followExif && exifPointer) {
    const nested = scanIfd(buf, exifPointer, le, tiff, false);
    if (nested) return nested;
  }
  return dateTime || null;
}

function ascii(buf: Uint8Array, offset: number, length: number): string {
  let out = '';
  for (let i = 0; i < length && offset + i < buf.length; i += 1) {
    const code = buf[offset + i];
    if (code === 0) break;
    out += String.fromCharCode(code);
  }
  return out;
}

function u16(buf: Uint8Array, offset: number, le: boolean): number {
  if (offset + 1 >= buf.length) return 0;
  return le ? buf[offset] | (buf[offset + 1] << 8) : (buf[offset] << 8) | buf[offset + 1];
}

function u32(buf: Uint8Array, offset: number, le: boolean): number {
  if (offset + 3 >= buf.length) return 0;
  const value = le
    ? (buf[offset] +
        (buf[offset + 1] << 8) +
        (buf[offset + 2] << 16) +
        buf[offset + 3] * 0x1000000) >>>
      0
    : (buf[offset] * 0x1000000 +
        (buf[offset + 1] << 16) +
        (buf[offset + 2] << 8) +
        buf[offset + 3]) >>>
      0;
  return value;
}
