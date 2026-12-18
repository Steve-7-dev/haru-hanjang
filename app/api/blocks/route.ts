import { blockUser, unblockUser } from '@/lib/server/accountSettings';
import { sql } from '@/lib/server/db';
import { requireUser } from '@/lib/server/session';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type BlockedRow = {
  id: string;
  username: string;
  display_name: string;
};

function mapUser(row: BlockedRow) {
  const nickname = (row.display_name || row.username || '').trim() || row.username;
  return {
    id: row.id,
    username: row.username,
    displayName: nickname,
    nickname,
  };
}

export async function GET() {
  const me = await requireUser();
  if (me instanceof Response) return me;
  const rows = await sql<BlockedRow>(
    `SELECT u.id, u.username, u.display_name
     FROM blocks b
     JOIN users u ON u.id = b.blocked_id
     WHERE b.blocker_id = $1
     ORDER BY b.created_at DESC`,
    [me.id],
  );
  return Response.json(
    { users: rows.map(mapUser) },
    { headers: { 'cache-control': 'private, no-store' } },
  );
}

export async function POST(request: Request) {
  const me = await requireUser();
  if (me instanceof Response) return me;
  let body: { userId?: string };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: '잘못된 요청이에요.' }, { status: 400 });
  }
  const targetId = (body.userId ?? '').trim();
  if (!targetId) return Response.json({ error: '차단할 사람을 지정해 주세요.' }, { status: 400 });
  if (targetId === me.id) {
    return Response.json({ error: '자기 자신은 차단할 수 없어요.' }, { status: 400 });
  }
  const target = await sql<{ id: string }>(`SELECT id FROM users WHERE id = $1 LIMIT 1`, [targetId]);
  if (!target.length) return Response.json({ error: '사용자를 찾을 수 없어요.' }, { status: 404 });
  await blockUser(me.id, targetId);
  return Response.json(
    { ok: true, blocked: true },
    { headers: { 'cache-control': 'private, no-store' } },
  );
}

export async function DELETE(request: Request) {
  const me = await requireUser();
  if (me instanceof Response) return me;
  const targetId = new URL(request.url).searchParams.get('userId')?.trim() ?? '';
  if (!targetId) return Response.json({ error: '차단을 해제할 사람을 지정해 주세요.' }, { status: 400 });
  await unblockUser(me.id, targetId);
  return Response.json(
    { ok: true, blocked: false },
    { headers: { 'cache-control': 'private, no-store' } },
  );
}
