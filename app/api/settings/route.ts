import { notBlockedSql, prefsPatchValues, updateUserPrefs } from '@/lib/server/accountSettings';
import { sql } from '@/lib/server/db';
import { getSessionUser, publicUser, requireUser } from '@/lib/server/session';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function counts(userId: string) {
  const rows = await sql<{ unread: string; saved: string; blocked: string }>(
    `SELECT
       (SELECT COUNT(*)::text FROM notifications WHERE user_id = $1 AND read = FALSE) AS unread,
       (SELECT COUNT(*)::text
          FROM saved_posts s
          JOIN posts p ON p.id = s.post_id
          JOIN users u ON u.id = p.author_id
          WHERE s.user_id = $1
            AND (u.is_private = FALSE OR p.author_id = $1)
            AND (p.confirmed_at IS NOT NULL OR p.author_id = $1)
            AND ${notBlockedSql('$1', 'u.id')}) AS saved,
       (SELECT COUNT(*)::text FROM blocks WHERE blocker_id = $1) AS blocked`,
    [userId],
  );
  return {
    unreadCount: Number(rows[0]?.unread ?? 0),
    savedCount: Number(rows[0]?.saved ?? 0),
    blockedCount: Number(rows[0]?.blocked ?? 0),
  };
}

export async function GET() {
  const me = await requireUser();
  if (me instanceof Response) return me;
  return Response.json(
    { user: publicUser(me), ...(await counts(me.id)) },
    { headers: { 'cache-control': 'private, no-store' } },
  );
}

export async function PATCH(request: Request) {
  const me = await requireUser();
  if (me instanceof Response) return me;
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: '잘못된 요청이에요.' }, { status: 400 });
  }
  const { values, error } = prefsPatchValues(body);
  if (error) return Response.json({ error }, { status: 400 });
  await updateUserPrefs(me.id, values);
  const fresh = await getSessionUser();
  if (!fresh) return Response.json({ error: '로그인이 필요해요.' }, { status: 401 });
  return Response.json(
    { user: publicUser(fresh), ...(await counts(fresh.id)) },
    { headers: { 'cache-control': 'private, no-store' } },
  );
}
