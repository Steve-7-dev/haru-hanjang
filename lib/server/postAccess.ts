import { notBlockedSql } from '@/lib/server/accountSettings';
import { sql } from '@/lib/server/db';

export type AccessiblePost = {
  id: string;
  author_id: string;
  is_private: boolean;
  comments_disabled: boolean;
  hide_like_count: boolean;
  author_hide_like_counts: boolean;
  comments_policy: string;
  viewer_follows: boolean;
  confirmed_at: string | null;
};

/**
 * Same visibility rule as feed: public authors, or the viewer's own posts,
 * and confirmed posts only (authors may still see their own drafts).
 */
export async function getAccessiblePost(
  postId: string,
  viewerId: string,
): Promise<AccessiblePost | null> {
  const rows = await sql<AccessiblePost>(
    `SELECT p.id, p.author_id, u.is_private,
            COALESCE(p.comments_disabled, FALSE) AS comments_disabled,
            COALESCE(p.hide_like_count, FALSE) AS hide_like_count,
            COALESCE(u.hide_like_counts, FALSE) AS author_hide_like_counts,
            COALESCE(u.comments_policy, 'everyone') AS comments_policy,
            EXISTS(
              SELECT 1 FROM follows f
              WHERE f.follower_id = $2 AND f.following_id = p.author_id
            ) AS viewer_follows,
            p.confirmed_at::text AS confirmed_at
     FROM posts p
     JOIN users u ON u.id = p.author_id
     WHERE p.id = $1
       AND (u.is_private = FALSE OR p.author_id = $2)
       AND (p.confirmed_at IS NOT NULL OR p.author_id = $2)
       AND ${notBlockedSql('$2', 'u.id')}
     LIMIT 1`,
    [postId, viewerId],
  );
  return rows[0] ?? null;
}
