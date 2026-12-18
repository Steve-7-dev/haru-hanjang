import { newId } from '@/lib/server/crypto';
import { withTransaction, sql } from '@/lib/server/db';
import { kstDayKey, kstHour } from '@/lib/server/kst';
import {
  parseCommentsPolicy,
  prefsFromRow,
  type CommentsPolicy,
  type UserPrefs,
} from '@/lib/server/userPrefs';

export type NotifyType = 'like' | 'comment' | 'follow' | 'reminder';

/** Hide posts between two people when either has blocked the other. */
export function notBlockedSql(viewerParam: string, userIdSql: string): string {
  return `NOT EXISTS (
    SELECT 1 FROM blocks b
    WHERE (b.blocker_id = ${viewerParam} AND b.blocked_id = ${userIdSql})
       OR (b.blocker_id = ${userIdSql} AND b.blocked_id = ${viewerParam})
  )`;
}

export async function isBlockedEither(a: string, b: string): Promise<boolean> {
  if (!a || !b || a === b) return false;
  const rows = await sql(
    `SELECT 1 FROM blocks
     WHERE (blocker_id = $1 AND blocked_id = $2)
        OR (blocker_id = $2 AND blocked_id = $1)
     LIMIT 1`,
    [a, b],
  );
  return rows.length > 0;
}

export async function loadUserPrefs(userId: string): Promise<UserPrefs | null> {
  const rows = await sql<Parameters<typeof prefsFromRow>[0]>(
    `SELECT COALESCE(comments_policy, 'everyone') AS comments_policy,
            COALESCE(hide_like_counts, FALSE) AS hide_like_counts,
            COALESCE(notify_likes, TRUE) AS notify_likes,
            COALESCE(notify_comments, TRUE) AS notify_comments,
            COALESCE(notify_follows, TRUE) AS notify_follows,
            COALESCE(notify_reminder, TRUE) AS notify_reminder,
            COALESCE(reminder_hour, 21) AS reminder_hour
     FROM users WHERE id = $1 LIMIT 1`,
    [userId],
  );
  const row = rows[0];
  if (!row) return null;
  return prefsFromRow(row);
}

function wants(type: NotifyType, prefs: UserPrefs): boolean {
  if (type === 'like') return prefs.notifyLikes;
  if (type === 'comment') return prefs.notifyComments;
  if (type === 'follow') return prefs.notifyFollows;
  return prefs.notifyReminder;
}

export async function notifyUser(input: {
  userId: string;
  type: Exclude<NotifyType, 'reminder'>;
  actorId: string;
  postId?: string | null;
  text: string;
}): Promise<void> {
  if (!input.userId || input.actorId === input.userId) return;
  const prefs = await loadUserPrefs(input.userId);
  if (!prefs || !wants(input.type, prefs)) return;
  if (await isBlockedEither(input.userId, input.actorId)) return;

  if (input.type === 'like' || input.type === 'follow') {
    const dup = await sql(
      `SELECT 1 FROM notifications
       WHERE user_id = $1 AND type = $2 AND actor_id = $3
         AND post_id IS NOT DISTINCT FROM $4
         AND read = FALSE
       LIMIT 1`,
      [input.userId, input.type, input.actorId, input.postId ?? null],
    );
    if (dup.length) return;
  }

  await sql(
    `INSERT INTO notifications (id, user_id, type, actor_id, post_id, body, read)
     VALUES ($1, $2, $3, $4, $5, $6, FALSE)`,
    [newId('n'), input.userId, input.type, input.actorId, input.postId ?? null, input.text],
  );
}

/** Create today's in-app reminder once the chosen KST hour has passed and no shot exists. */
export async function ensureDailyReminder(userId: string): Promise<void> {
  const prefs = await loadUserPrefs(userId);
  if (!prefs || !prefs.notifyReminder) return;
  if (kstHour() < prefs.reminderHour) return;
  const day = kstDayKey();
  const posted = await sql(
    `SELECT 1 FROM posts WHERE author_id = $1 AND day_key = $2 LIMIT 1`,
    [userId, day],
  );
  if (posted.length) return;
  await sql(
    `INSERT INTO notifications (id, user_id, type, day_key, body, read)
     SELECT $1, $2, 'reminder', $3, $4, FALSE
     WHERE NOT EXISTS (
       SELECT 1 FROM notifications
       WHERE user_id = $2 AND type = 'reminder' AND day_key = $3
     )`,
    [newId('n'), userId, day, '오늘의 한 장을 아직 올리지 않았어요.'],
  );
}

export async function blockUser(blockerId: string, blockedId: string): Promise<void> {
  await withTransaction(async (query) => {
    await query(
      `INSERT INTO blocks (blocker_id, blocked_id) VALUES ($1, $2)
       ON CONFLICT DO NOTHING`,
      [blockerId, blockedId],
    );
    await query(
      `DELETE FROM follows
       WHERE (follower_id = $1 AND following_id = $2)
          OR (follower_id = $2 AND following_id = $1)`,
      [blockerId, blockedId],
    );
  });
}

export async function unblockUser(blockerId: string, blockedId: string): Promise<void> {
  await sql(`DELETE FROM blocks WHERE blocker_id = $1 AND blocked_id = $2`, [blockerId, blockedId]);
}

const POLICY_COLUMN: Record<keyof UserPrefs, string> = {
  commentsPolicy: 'comments_policy',
  hideLikeCounts: 'hide_like_counts',
  notifyLikes: 'notify_likes',
  notifyComments: 'notify_comments',
  notifyFollows: 'notify_follows',
  notifyReminder: 'notify_reminder',
  reminderHour: 'reminder_hour',
};

export function prefsPatchValues(body: Record<string, unknown>): {
  values: Partial<UserPrefs>;
  error: string | null;
} {
  const values: Partial<UserPrefs> = {};
  if (body.commentsPolicy != null) {
    if (body.commentsPolicy !== 'everyone' && body.commentsPolicy !== 'followers' && body.commentsPolicy !== 'off') {
      return { values, error: '댓글 설정을 확인해 주세요.' };
    }
    values.commentsPolicy = body.commentsPolicy as CommentsPolicy;
  }
  if (body.hideLikeCounts != null) {
    if (typeof body.hideLikeCounts !== 'boolean') return { values, error: '좋아요 수 설정을 확인해 주세요.' };
    values.hideLikeCounts = body.hideLikeCounts;
  }
  for (const key of ['notifyLikes', 'notifyComments', 'notifyFollows', 'notifyReminder'] as const) {
    if (body[key] != null) {
      if (typeof body[key] !== 'boolean') return { values, error: '알림 설정을 확인해 주세요.' };
      values[key] = body[key] as boolean;
    }
  }
  if (body.reminderHour != null) {
    const hour = typeof body.reminderHour === 'number' ? body.reminderHour : Number(body.reminderHour);
    if (!Number.isInteger(hour) || hour < 0 || hour > 23) {
      return { values, error: '리마인더 시간을 확인해 주세요.' };
    }
    values.reminderHour = hour;
  }
  if (!Object.keys(values).length) return { values, error: '바꿀 설정이 없어요.' };
  return { values, error: null };
}

export async function updateUserPrefs(userId: string, values: Partial<UserPrefs>): Promise<void> {
  const sets: string[] = [];
  const params: unknown[] = [];
  for (const key of Object.keys(values) as (keyof UserPrefs)[]) {
    const column = POLICY_COLUMN[key];
    params.push(values[key]);
    sets.push(`${column} = $${params.length}`);
  }
  params.push(userId);
  await sql(`UPDATE users SET ${sets.join(', ')} WHERE id = $${params.length}`, params);
}

export async function deleteUserAccount(userId: string): Promise<void> {
  await withTransaction(async (query) => {
    await query(
      `DELETE FROM comments
       WHERE author_id = $1
          OR post_id IN (SELECT id FROM posts WHERE author_id = $1)`,
      [userId],
    );
    await query(
      `DELETE FROM likes
       WHERE user_id = $1
          OR post_id IN (SELECT id FROM posts WHERE author_id = $1)`,
      [userId],
    );
    await query(
      `DELETE FROM saved_posts
       WHERE user_id = $1
          OR post_id IN (SELECT id FROM posts WHERE author_id = $1)`,
      [userId],
    );
    await query(
      `DELETE FROM notifications
       WHERE user_id = $1 OR actor_id = $1
          OR post_id IN (SELECT id FROM posts WHERE author_id = $1)`,
      [userId],
    );
    await query(`DELETE FROM follows WHERE follower_id = $1 OR following_id = $1`, [userId]);
    await query(`DELETE FROM blocks WHERE blocker_id = $1 OR blocked_id = $1`, [userId]);
    await query(`DELETE FROM posts WHERE author_id = $1`, [userId]);
    await query(`DELETE FROM media WHERE owner_id = $1`, [userId]);
    await query(`DELETE FROM sessions WHERE user_id = $1`, [userId]);
    await query(`DELETE FROM oauth_identities WHERE user_id = $1`, [userId]);
    await query(`DELETE FROM email_verifications WHERE user_id = $1`, [userId]);
    await query(`DELETE FROM daily_shot_locks WHERE user_id = $1`, [userId]);
    await query(`DELETE FROM users WHERE id = $1`, [userId]);
  });
}

export { parseCommentsPolicy };
