import { sql } from '@/lib/server/db';
import { requireUser } from '@/lib/server/session';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const me = await requireUser();
  if (me instanceof Response) return me;

  let body: { userId?: string };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: '잘못된 요청이에요.' }, { status: 400 });
  }

  const targetId = typeof body.userId === 'string' ? body.userId.trim() : '';
  if (!targetId) {
    return Response.json({ error: '팔로우할 사용자를 지정해 주세요.' }, { status: 400 });
  }
  if (targetId === me.id) {
    return Response.json({ error: '자기 자신은 팔로우할 수 없어요.' }, { status: 400 });
  }

  const target = await sql<{ id: string }>(`SELECT id FROM users WHERE id = $1 LIMIT 1`, [targetId]);
  if (!target.length) {
    return Response.json({ error: '사용자를 찾을 수 없어요.' }, { status: 404 });
  }

  await sql(
    `INSERT INTO follows (follower_id, following_id) VALUES ($1, $2)
     ON CONFLICT DO NOTHING`,
    [me.id, targetId],
  );

  return Response.json({ ok: true, following: true }, { headers: { 'cache-control': 'private, no-store' } });
}

export async function DELETE(request: Request) {
  const me = await requireUser();
  if (me instanceof Response) return me;

  const url = new URL(request.url);
  const targetId = (url.searchParams.get('userId') || '').trim();
  if (!targetId) {
    return Response.json({ error: '언팔로우할 사용자를 지정해 주세요.' }, { status: 400 });
  }

  await sql(`DELETE FROM follows WHERE follower_id = $1 AND following_id = $2`, [me.id, targetId]);

  return Response.json({ ok: true, following: false }, { headers: { 'cache-control': 'private, no-store' } });
}
