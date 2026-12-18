import { ensureDailyReminder } from '@/lib/server/accountSettings';
import { sql } from '@/lib/server/db';
import { formatKstDateTime } from '@/lib/server/kst';
import { requireUser } from '@/lib/server/session';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type NoteRow = {
  id: string;
  type: 'like' | 'comment' | 'follow' | 'reminder';
  post_id: string | null;
  body: string;
  read: boolean;
  created_at: string;
};

export async function GET() {
  const me = await requireUser();
  if (me instanceof Response) return me;
  await ensureDailyReminder(me.id);
  const rows = await sql<NoteRow>(
    `SELECT id, type, post_id, body, read, created_at::text
     FROM notifications
     WHERE user_id = $1
     ORDER BY created_at DESC
     LIMIT 50`,
    [me.id],
  );
  return Response.json(
    {
      notifications: rows.map((row) => ({
        id: row.id,
        type: row.type,
        postId: row.post_id,
        text: row.body,
        read: Boolean(row.read),
        createdAt: row.created_at,
        createdAtLabel: formatKstDateTime(row.created_at),
      })),
    },
    { headers: { 'cache-control': 'private, no-store' } },
  );
}

export async function POST() {
  const me = await requireUser();
  if (me instanceof Response) return me;
  await sql(`UPDATE notifications SET read = TRUE WHERE user_id = $1 AND read = FALSE`, [me.id]);
  return Response.json({ ok: true }, { headers: { 'cache-control': 'private, no-store' } });
}
