import { sql } from '@/lib/server/db';
import {
  resizeThumbBytes,
  type ThumbWidth,
} from '@/lib/server/imageResize';

function asBuffer(raw: Buffer | Uint8Array): Buffer {
  return Buffer.isBuffer(raw) ? raw : Buffer.from(raw);
}

export async function readStoredThumb(
  mediaId: string,
  width: ThumbWidth,
  sourceLen: number,
): Promise<{ bytes: Buffer; contentType: string } | null> {
  try {
    const rows = await sql<{ bytes: Buffer | Uint8Array; content_type: string; source_len: number }>(
      `SELECT bytes, content_type, source_len FROM media_thumbs
       WHERE media_id = $1 AND width = $2 LIMIT 1`,
      [mediaId, width],
    );
    const row = rows[0];
    if (row && Number(row.source_len) === sourceLen) {
      return { bytes: asBuffer(row.bytes), contentType: row.content_type };
    }
  } catch {
    /* table may be missing on a process that has not migrated yet */
  }
  return null;
}

export async function loadOrCreateThumb(
  mediaId: string,
  source: Buffer,
  sourceLen: number,
  width: ThumbWidth,
  cachePrefix = '',
): Promise<{ bytes: Buffer; contentType: string }> {
  const stored = await readStoredThumb(mediaId, width, sourceLen);
  if (stored) return stored;

  const thumb = await resizeThumbBytes(`${cachePrefix}${mediaId}:${width}:${sourceLen}`, source, width);

  try {
    await sql(
      `INSERT INTO media_thumbs (media_id, width, source_len, content_type, bytes)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (media_id, width) DO UPDATE
       SET source_len = EXCLUDED.source_len,
           content_type = EXCLUDED.content_type,
           bytes = EXCLUDED.bytes,
           created_at = NOW()`,
      [mediaId, width, sourceLen, thumb.contentType, thumb.bytes],
    );
  } catch {
    /* keep serving the generated thumb even if persistence fails */
  }

  return thumb;
}

export async function warmMediaThumbs(
  mediaId: string,
  source: Buffer,
  contentType: string,
): Promise<void> {
  if (!contentType.startsWith('image/') || contentType === 'image/gif') return;
  const sourceLen = source.length;
  await Promise.all(
    ([128, 256, 640] as ThumbWidth[]).map((width) =>
      loadOrCreateThumb(mediaId, source, sourceLen, width).catch(() => undefined),
    ),
  );
}
