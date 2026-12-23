import { notBlockedSql } from '@/lib/server/accountSettings';
import { avatarUrl } from '@/lib/server/avatar';
import { sql } from '@/lib/server/db';
import { kstDayKey } from '@/lib/server/kst';
import { requireUser } from '@/lib/server/session';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type StoryRow = {
  id: string;
  username: string;
  display_name: string;
  avatar_media_id: string | null;
  has_today: boolean;
};

/**
 * Instagram-style stories tray: self first, then accounts the viewer follows.
 * Never includes non-followed strangers. Empty follows → self only.
 */
export async function GET() {
  const me = await requireUser();
  if (me instanceof Response) return me;

  const dayKey = kstDayKey();

  const selfToday = await sql<{ c: string }>(
    `SELECT COUNT(*)::text AS c FROM posts
     WHERE author_id = $1 AND day_key = $2 AND confirmed_at IS NOT NULL`,
    [me.id, dayKey],
  );

  const following = await sql<StoryRow>(
    `SELECT u.id, u.username, u.display_name, u.avatar_media_id,
            EXISTS(
              SELECT 1 FROM posts p
              WHERE p.author_id = u.id AND p.day_key = $2 AND p.confirmed_at IS NOT NULL
            ) AS has_today
     FROM follows f
     JOIN users u ON u.id = f.following_id
     WHERE f.follower_id = $1
       AND ${notBlockedSql('$1', 'u.id')}
     ORDER BY has_today DESC, u.username ASC`,
    [me.id, dayKey],
  );

  const nickname = (me.displayName || me.username || '').trim() || me.username;
  const stories = [
    {
      userId: me.id,
      username: me.username,
      displayName: nickname,
      nickname,
      avatarUri: avatarUrl(me.id, me.avatarMediaId),
      hasTodayPost: Number(selfToday[0]?.c ?? 0) > 0,
      isSelf: true,
    },
    ...following.map((row) => {
      const name = (row.display_name || row.username || '').trim() || row.username;
      return {
        userId: row.id,
        username: row.username,
        displayName: name,
        nickname: name,
        avatarUri: avatarUrl(row.id, row.avatar_media_id),
        hasTodayPost: Boolean(row.has_today),
        isSelf: false,
      };
    }),
  ];

  return Response.json({ stories }, { headers: { 'cache-control': 'private, no-store' } });
}
