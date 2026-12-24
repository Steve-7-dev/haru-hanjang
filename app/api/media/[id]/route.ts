import { isBlockedEither } from '@/lib/server/accountSettings';
import { sql } from '@/lib/server/db';
import { kstDayKey } from '@/lib/server/kst';
import { getSessionUser } from '@/lib/server/session';
import { viewerHasConfirmedToday } from '@/lib/server/today';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_request: Request, ctx: Ctx) {
  const me = await getSessionUser();
  if (!me) {
    return Response.json({ error: '로그인이 필요해요.' }, { status: 401 });
  }
  const { id } = await ctx.params;

  const rows = await sql<{
    content_type: string;
    bytes: Buffer | Uint8Array;
    owner_id: string;
    is_private: boolean;
    is_published: boolean;
    post_day_key: string | null;
  }>(
    `SELECT m.content_type, m.bytes, m.owner_id, u.is_private,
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
  // Draft/unconfirmed (and orphan) media is author-only; published media follows account privacy.
  if (!isOwner && (!isPublished || isPrivate)) {
    return Response.json({ error: '권한이 없어요.' }, { status: 403 });
  }
  // Today's shots of others stay closed until the viewer locks their own today shot.
  if (!isOwner && isPublished && row.post_day_key === kstDayKey()) {
    const unlocked = await viewerHasConfirmedToday(me.id);
    if (!unlocked) {
      return Response.json({ error: '권한이 없어요.' }, { status: 403 });
    }
  }

  const buf = Buffer.isBuffer(row.bytes) ? row.bytes : Buffer.from(row.bytes);
  const body = new Uint8Array(buf);
  return new Response(body, {
    headers: {
      'content-type': row.content_type,
      'cache-control': 'private, no-store',
    },
  });
}
