import { isBlockedEither } from '@/lib/server/accountSettings';
import { sql } from '@/lib/server/db';
import { parseThumbWidth } from '@/lib/server/imageResize';
import { bytesResponse, mediaEtag, notModified } from '@/lib/server/mediaResponse';
import { loadOrCreateThumb, readStoredThumb } from '@/lib/server/mediaThumbs';
import { getSessionUser } from '@/lib/server/session';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Ctx = { params: Promise<{ id: string }> };

export async function GET(request: Request, ctx: Ctx) {
  const me = await getSessionUser();
  if (!me) return Response.json({ error: '로그인이 필요해요.' }, { status: 401 });

  const { id } = await ctx.params;
  if (!id || (id !== me.id && (await isBlockedEither(me.id, id)))) {
    return Response.json({ error: '프로필 사진을 찾을 수 없어요.' }, { status: 404 });
  }

  const url = new URL(request.url);
  const width = parseThumbWidth(url.searchParams.get('w')) ?? 128;

  const meta = await sql<{
    media_id: string;
    content_type: string;
    byte_len: string;
  }>(
    `SELECT m.id AS media_id, m.content_type, COALESCE(octet_length(m.bytes), 0)::text AS byte_len
     FROM users u
     JOIN media m ON m.id = u.avatar_media_id AND m.owner_id = u.id
     WHERE u.id = $1
     LIMIT 1`,
    [id],
  );
  const row = meta[0];
  if (!row) return Response.json({ error: '프로필 사진을 찾을 수 없어요.' }, { status: 404 });

  const byteLen = Number(row.byte_len) || 0;
  const etag = mediaEtag(row.media_id, byteLen, width);
  const cached = notModified(request, etag);
  if (cached) return cached;

  const stored = await readStoredThumb(row.media_id, width, byteLen);
  if (stored) return bytesResponse(stored.bytes, stored.contentType, etag);

  const blobRows = await sql<{ bytes: Buffer | Uint8Array }>(
    `SELECT bytes FROM media WHERE id = $1 LIMIT 1`,
    [row.media_id],
  );
  const raw = blobRows[0]?.bytes;
  if (!raw) return Response.json({ error: '프로필 사진을 찾을 수 없어요.' }, { status: 404 });
  const buf = Buffer.isBuffer(raw) ? raw : Buffer.from(raw);

  try {
    const thumb = await loadOrCreateThumb(row.media_id, buf, byteLen, width, 'avatar:');
    return bytesResponse(thumb.bytes, thumb.contentType, etag);
  } catch {
    return bytesResponse(buf, row.content_type, etag);
  }
}
