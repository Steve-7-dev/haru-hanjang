import { sql } from './db';
import { formatKstDateTime, kstDayKey } from './kst';

export type TodayPostRow = {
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
};

/** True when today's shot is locked (confirmed, including after delete). */
export async function viewerHasConfirmedToday(userId: string, dayKey = kstDayKey()): Promise<boolean> {
  const rows = await sql<{ confirmed: boolean }>(
    `SELECT (
       EXISTS(
         SELECT 1 FROM daily_shot_locks WHERE user_id = $1 AND day_key = $2
       )
       OR EXISTS(
         SELECT 1 FROM posts
         WHERE author_id = $1 AND day_key = $2 AND confirmed_at IS NOT NULL
       )
     ) AS confirmed`,
    [userId, dayKey],
  );
  return Boolean(rows[0]?.confirmed);
}

export async function getTodayLock(userId: string, dayKey = kstDayKey()) {
  const rows = await sql<{ confirmed_at: string }>(
    `SELECT confirmed_at::text FROM daily_shot_locks WHERE user_id = $1 AND day_key = $2 LIMIT 1`,
    [userId, dayKey],
  );
  return rows[0] ?? null;
}

export async function getTodayPost(userId: string, dayKey = kstDayKey()) {
  const rows = await sql<TodayPostRow>(
    `SELECT p.id, p.author_id, p.day_key, p.media_id, m.content_type,
            p.caption,
            p.created_at::text, p.updated_at::text, p.confirmed_at::text AS confirmed_at,
            COALESCE(p.hide_like_count, FALSE) AS hide_like_count,
            COALESCE(p.comments_disabled, FALSE) AS comments_disabled
     FROM posts p
     JOIN media m ON m.id = p.media_id
     WHERE p.author_id = $1 AND p.day_key = $2 LIMIT 1`,
    [userId, dayKey],
  );
  return rows[0] ?? null;
}

export function mapTodayPost(row: TodayPostRow) {
  return {
    id: row.id,
    authorId: row.author_id,
    dayKey: row.day_key,
    imageUri: `/api/media/${row.media_id}`,
    contentType: row.content_type,
    caption: row.caption,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    confirmedAt: row.confirmed_at,
    confirmed: Boolean(row.confirmed_at),
    createdAtLabel: formatKstDateTime(row.created_at),
    hideLikeCount: Boolean(row.hide_like_count),
    commentsDisabled: Boolean(row.comments_disabled),
  };
}
