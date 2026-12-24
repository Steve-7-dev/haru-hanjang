import { notBlockedSql } from '@/lib/server/accountSettings';
import { sql } from '@/lib/server/db';
import { FEED_POST_SELECT, mapFeedPost, type FeedPostRow } from '@/lib/server/feedPosts';
import { kstDayKey } from '@/lib/server/kst';
import { requireUser } from '@/lib/server/session';
import { viewerHasConfirmedToday } from '@/lib/server/today';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Public discovery grid. Past confirmed public posts stay visible.
 * Other people's today shots stay hidden until the viewer confirms their own today shot.
 */
export async function GET() {
  const me = await requireUser();
  if (me instanceof Response) return me;

  const today = kstDayKey();
  const viewerConfirmed = await viewerHasConfirmedToday(me.id, today);

  const rows = await sql<FeedPostRow>(
    `${FEED_POST_SELECT}
     FROM posts p
     JOIN media m ON m.id = p.media_id
     JOIN users u ON u.id = p.author_id
     WHERE (u.is_private = FALSE OR p.author_id = $1)
       AND (p.confirmed_at IS NOT NULL OR p.author_id = $1)
       AND ${notBlockedSql('$1', 'u.id')}
       AND (
         p.author_id = $1
         OR p.day_key < $2
         OR (p.day_key = $2 AND $3::boolean)
       )
     ORDER BY p.created_at DESC
     LIMIT 100`,
    [me.id, today, viewerConfirmed],
  );

  return Response.json(
    {
      posts: rows.map((r) => mapFeedPost(r, me.id)),
      todayDayKey: today,
      viewerConfirmed,
    },
    { headers: { 'cache-control': 'private, no-store' } },
  );
}
