import { sql } from '@/lib/server/db';
import { formatKstDateTime } from '@/lib/server/kst';
import { requireUser } from '@/lib/server/session';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type FeedRow = {
  id: string;
  author_id: string;
  day_key: string;
  media_id: string;
  content_type: string;
  caption: string;
  created_at: string;
  updated_at: string;
  confirmed_at: string | null;
  hide_like_count: boolean;
  comments_disabled: boolean;
  username: string;
  display_name: string;
  like_count: string;
  comment_count: string;
  liked_by_me: boolean;
};

export async function GET() {
  const me = await requireUser();
  if (me instanceof Response) return me;

  const rows = await sql<FeedRow>(
    `SELECT p.id, p.author_id, p.day_key, p.media_id, m.content_type, p.caption,
            p.created_at::text, p.updated_at::text, p.confirmed_at::text AS confirmed_at,
            COALESCE(p.hide_like_count, FALSE) AS hide_like_count,
            COALESCE(p.comments_disabled, FALSE) AS comments_disabled,
            u.username, u.display_name,
            (SELECT COUNT(*)::text FROM likes l WHERE l.post_id = p.id) AS like_count,
            (SELECT COUNT(*)::text FROM comments c WHERE c.post_id = p.id) AS comment_count,
            EXISTS(SELECT 1 FROM likes l WHERE l.post_id = p.id AND l.user_id = $1) AS liked_by_me
     FROM posts p
     JOIN media m ON m.id = p.media_id
     JOIN users u ON u.id = p.author_id
     WHERE (u.is_private = FALSE OR p.author_id = $1)
       AND (p.confirmed_at IS NOT NULL OR p.author_id = $1)
     ORDER BY p.created_at DESC
     LIMIT 100`,
    [me.id],
  );

  const posts = rows.map((r) => {
    const hideLikeCount = Boolean(r.hide_like_count);
    const isOwner = r.author_id === me.id;
    const canSeeLikes = !hideLikeCount || isOwner;
    return {
      id: r.id,
      authorId: r.author_id,
      dayKey: r.day_key,
      imageUri: `/api/media/${r.media_id}`,
      contentType: r.content_type,
      caption: r.caption,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
      confirmedAt: r.confirmed_at,
      confirmed: Boolean(r.confirmed_at),
      createdAtLabel: formatKstDateTime(r.created_at),
      author: {
        id: r.author_id,
        username: r.username,
        displayName: r.display_name || r.username,
        nickname: r.display_name || r.username,
      },
      // Never expose like totals to non-owners when the author hid them.
      ...(canSeeLikes ? { likeCount: Number(r.like_count) } : {}),
      commentCount: Number(r.comment_count),
      likedByMe: r.liked_by_me,
      hideLikeCount,
      commentsDisabled: Boolean(r.comments_disabled),
    };
  });

  return Response.json({ posts }, { headers: { 'cache-control': 'private, no-store' } });
}
