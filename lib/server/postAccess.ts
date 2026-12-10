import { sql } from '@/lib/server/db';

export type AccessiblePost = {
  id: string;
  author_id: string;
  is_private: boolean;
  comments_disabled: boolean;
  hide_like_count: boolean;
};

/**
 * Same visibility rule as feed/media: public authors, or the viewer's own posts.
 */
export async function getAccessiblePost(
  postId: string,
  viewerId: string,
): Promise<AccessiblePost | null> {
  const rows = await sql<AccessiblePost>(
    `SELECT p.id, p.author_id, u.is_private,
            COALESCE(p.comments_disabled, FALSE) AS comments_disabled,
            COALESCE(p.hide_like_count, FALSE) AS hide_like_count
     FROM posts p
     JOIN users u ON u.id = p.author_id
     WHERE p.id = $1
       AND (u.is_private = FALSE OR p.author_id = $2)
     LIMIT 1`,
    [postId, viewerId],
  );
  return rows[0] ?? null;
}
