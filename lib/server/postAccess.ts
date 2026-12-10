import { sql } from '@/lib/server/db';

export type AccessiblePost = {
  id: string;
  author_id: string;
  is_private: boolean;
  comments_disabled: boolean;
  hide_like_count: boolean;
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
            p.confirmed_at::text AS confirmed_at
     FROM posts p
     JOIN users u ON u.id = p.author_id
     WHERE p.id = $1
       AND (u.is_private = FALSE OR p.author_id = $2)
       AND (p.confirmed_at IS NOT NULL OR p.author_id = $2)
     LIMIT 1`,
    [postId, viewerId],
  );
  return rows[0] ?? null;
}
