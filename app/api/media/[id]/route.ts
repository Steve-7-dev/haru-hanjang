import { isBlockedEither } from '@/lib/server/accountSettings';
import { sql } from '@/lib/server/db';
import {
  isResizableImage,
  parseThumbWidth,
} from '@/lib/server/imageResize';
import { kstDayKey } from '@/lib/server/kst';
import { bytesResponse, mediaEtag, notModified } from '@/lib/server/mediaResponse';
import { loadOrCreateThumb, readStoredThumb } from '@/lib/server/mediaThumbs';
import { getSessionUser } from '@/lib/server/session';
import { viewerHasConfirmedToday } from '@/lib/server/today';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Ctx = { params: Promise<{ id: string }> };

export async function GET(request: Request, ctx: Ctx) {
  const me = await getSessionUser();
  if (!me) {
    return Response.json({ error: '로그인이 필요해요.' }, { status: 401 });
  }
  const { id } = await ctx.params;
  const width = parseThumbWidth(new URL(request.url).searchParams.get('w'));

  const rows = await sql<{
    content_type: string;
    owner_id: string;
    byte_len: string;
    is_private: boolean;
    is_published: boolean;
    post_day_key: string | null;
  }>(
    `SELECT m.content_type, m.owner_id, COALESCE(octet_length(m.bytes), 0)::text AS byte_len,
            u.is_private,
            EXISTS(
              SELECT 1 FROM posts p
              WHERE p.media_id = m.id AND p.confirmed_at IS NOT NULL
            ) AS is_published,
            (
              SELECT p.day_key FROM posts p
              WHERE p.media_id = m.id
              LIMIT 1
            ) AS post_day_key
     FROM media m
     JOIN users u ON u.id = m.owner_id
     WHERE m.id = $1 LIMIT 1`,
    [id],
  );
  const row = rows[0];
  if (!row) {
    return Response.json({ error: '미디어를 찾을 수 없어요.' }, { status: 404 });
  }

  const isOwner = row.owner_id === me.id;
  const isPublished = Boolean(row.is_published);
  const isPrivate = Boolean(row.is_private);
  if (!isOwner && (await isBlockedEither(me.id, row.owner_id))) {
    return Response.json({ error: '권한이 없어요.' }, { status: 403 });
  }
  if (!isOwner && (!isPublished || isPrivate)) {
    return Response.json({ error: '권한이 없어요.' }, { status: 403 });
  }
  if (!isOwner && isPublished && row.post_day_key === kstDayKey()) {
    const unlocked = await viewerHasConfirmedToday(me.id);
    if (!unlocked) {
      return Response.json({ error: '권한이 없어요.' }, { status: 403 });
    }
  }

  const byteLen = Number(row.byte_len) || 0;
  const useThumb = Boolean(width && isResizableImage(row.content_type));
  const etag = mediaEtag(id, byteLen, useThumb ? width : null);
  const cached = notModified(request, etag);
  if (cached) return cached;

  if (useThumb && width) {
    const stored = await readStoredThumb(id, width, byteLen);
    if (stored) return bytesResponse(stored.bytes, stored.contentType, etag);
  }

  const blobRows = await sql<{ bytes: Buffer | Uint8Array }>(
    `SELECT bytes FROM media WHERE id = $1 LIMIT 1`,
    [id],
  );
  const raw = blobRows[0]?.bytes;
  if (!raw) {
    return Response.json({ error: '미디어를 찾을 수 없어요.' }, { status: 404 });
  }
  const buf = Buffer.isBuffer(raw) ? raw : Buffer.from(raw);

  if (useThumb && width) {
    try {
      const thumb = await loadOrCreateThumb(id, buf, byteLen, width);
      return bytesResponse(thumb.bytes, thumb.contentType, etag);
    } catch {
      /* fall through to original if resize fails (tiny/corrupt fixtures) */
    }
  }

  return bytesResponse(buf, row.content_type, etag);
}
