import { notBlockedSql } from '@/lib/server/accountSettings';
import { sql } from '@/lib/server/db';
import {
  FEED_POST_SELECT,
  mapFeedPost,
  mapLockedFeedPost,
  type FeedPostRow,
} from '@/lib/server/feedPosts';
import { kstDayKey } from '@/lib/server/kst';
import { requireUser } from '@/lib/server/session';
import { getTodayPost, viewerHasConfirmedToday } from '@/lib/server/today';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const me = await requireUser();
  if (me instanceof Response) return me;

  const today = kstDayKey();
  const [ownToday, confirmedToday] = await Promise.all([
    getTodayPost(me.id, today),
    viewerHasConfirmedToday(me.id, today),
  ]);
  const viewerConfirmed = Boolean(ownToday?.confirmed_at) || confirmedToday;

  const rows = await sql<FeedPostRow>(
    `${FEED_POST_SELECT}
     FROM posts p
     JOIN media m ON m.id = p.media_id
     JOIN users u ON u.id = p.author_id
     WHERE p.day_key = $2
       AND (u.is_private = FALSE OR p.author_id = $1)
       AND (p.confirmed_at IS NOT NULL OR p.author_id = $1)
       AND (
         p.author_id = $1
         OR EXISTS (
           SELECT 1 FROM follows f
           WHERE f.follower_id = $1 AND f.following_id = p.author_id
         )
       )
       AND ${notBlockedSql('$1', 'u.id')}
     ORDER BY CASE WHEN p.author_id = $1 THEN 0 ELSE 1 END, p.created_at DESC
     LIMIT 100`,
    [me.id, today],
  );

  const posts = rows.map((r) => {
    const locked = !viewerConfirmed && r.author_id !== me.id;
    if (locked) return mapLockedFeedPost(r);
    return mapFeedPost(r, me.id);
  });

  return Response.json(
    {
      posts,
      todayDayKey: today,
      viewerConfirmed,
      hasOwnTodayPost: Boolean(ownToday),
      ownTodayConfirmed: Boolean(ownToday?.confirmed_at) || viewerConfirmed,
      locked: !viewerConfirmed,
    },
    { headers: { 'cache-control': 'private, no-store' } },
  );
}
