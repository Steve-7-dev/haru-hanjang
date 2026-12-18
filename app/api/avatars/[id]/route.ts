import { isBlockedEither } from '@/lib/server/accountSettings';
import { sql } from '@/lib/server/db';
import { getSessionUser } from '@/lib/server/session';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_request: Request, ctx: Ctx) {
  const me = await getSessionUser();
  if (!me) return Response.json({ error: '로그인이 필요해요.' }, { status: 401 });

  const { id } = await ctx.params;
  if (!id || (id !== me.id && (await isBlockedEither(me.id, id)))) {
    return Response.json({ error: '프로필 사진을 찾을 수 없어요.' }, { status: 404 });
  }

  const rows = await sql<{ content_type: string; bytes: Buffer | Uint8Array }>(
    `SELECT m.content_type, m.bytes
     FROM users u
     JOIN media m ON m.id = u.avatar_media_id AND m.owner_id = u.id
     WHERE u.id = $1
     LIMIT 1`,
    [id],
  );
  const row = rows[0];
  if (!row) return Response.json({ error: '프로필 사진을 찾을 수 없어요.' }, { status: 404 });

  const buf = Buffer.isBuffer(row.bytes) ? row.bytes : Buffer.from(row.bytes);
  return new Response(new Uint8Array(buf), {
    headers: {
      'content-type': row.content_type,
      'cache-control': 'private, max-age=86400',
    },
  });
}
