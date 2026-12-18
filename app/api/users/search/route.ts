import { sql } from '@/lib/server/db';
import { requireUser } from '@/lib/server/session';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const me = await requireUser();
  if (me instanceof Response) return me;
  const raw = new URL(request.url).searchParams.get('q') ?? '';
  const q = raw.trim().replace(/[%_\\]/g, '').slice(0, 20);
  if (!q) {
    return Response.json({ users: [] }, { headers: { 'cache-control': 'private, no-store' } });
  }
  const rows = await sql<{
    id: string;
    username: string;
    display_name: string;
    blocked: boolean;
  }>(
    `SELECT u.id, u.username, u.display_name,
            EXISTS(
              SELECT 1 FROM blocks b WHERE b.blocker_id = $1 AND b.blocked_id = u.id
            ) AS blocked
     FROM users u
     WHERE u.id <> $1
       AND (u.username ILIKE $2 OR u.display_name ILIKE $2)
     ORDER BY u.username ASC
     LIMIT 8`,
    [me.id, `%${q}%`],
  );
  return Response.json(
    {
      users: rows.map((row) => {
        const nickname = (row.display_name || row.username || '').trim() || row.username;
        return {
          id: row.id,
          username: row.username,
          displayName: nickname,
          nickname,
          blockedByMe: Boolean(row.blocked),
        };
      }),
    },
    { headers: { 'cache-control': 'private, no-store' } },
  );
}
