export type CommentsPolicy = 'everyone' | 'followers' | 'off';

export type UserPrefs = {
  commentsPolicy: CommentsPolicy;
  hideLikeCounts: boolean;
  notifyLikes: boolean;
  notifyComments: boolean;
  notifyFollows: boolean;
  notifyReminder: boolean;
  reminderHour: number;
};

export type PrefRow = {
  comments_policy?: string | null;
  hide_like_counts?: boolean | null;
  notify_likes?: boolean | null;
  notify_comments?: boolean | null;
  notify_follows?: boolean | null;
  notify_reminder?: boolean | null;
  reminder_hour?: number | string | null;
};

export function parseCommentsPolicy(raw: string | null | undefined): CommentsPolicy {
  if (raw === 'followers' || raw === 'off') return raw;
  return 'everyone';
}

export function clampReminderHour(value: unknown): number {
  if (value == null || value === '') return 21;
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isInteger(n) || n < 0 || n > 23) return 21;
  return n;
}

export function prefsFromRow(row: PrefRow | null | undefined): UserPrefs {
  return {
    commentsPolicy: parseCommentsPolicy(row?.comments_policy),
    hideLikeCounts: Boolean(row?.hide_like_counts),
    notifyLikes: row?.notify_likes !== false,
    notifyComments: row?.notify_comments !== false,
    notifyFollows: row?.notify_follows !== false,
    notifyReminder: row?.notify_reminder !== false,
    reminderHour: clampReminderHour(row?.reminder_hour),
  };
}

/** Columns selected from `users` (no table alias). */
export const USER_PREF_SQL = `
  COALESCE(comments_policy, 'everyone') AS comments_policy,
  COALESCE(hide_like_counts, FALSE) AS hide_like_counts,
  COALESCE(notify_likes, TRUE) AS notify_likes,
  COALESCE(notify_comments, TRUE) AS notify_comments,
  COALESCE(notify_follows, TRUE) AS notify_follows,
  COALESCE(notify_reminder, TRUE) AS notify_reminder,
  COALESCE(reminder_hour, 21) AS reminder_hour
`;

export function commentsPolicyLabel(policy: CommentsPolicy): string {
  if (policy === 'followers') return '팔로워만';
  if (policy === 'off') return '끄기';
  return '모두';
}

export function canSeeLikeCount(opts: {
  viewerId: string;
  authorId: string;
  postHides: boolean;
  authorHides: boolean;
}): boolean {
  if (opts.authorHides) return false;
  if (opts.postHides && opts.viewerId !== opts.authorId) return false;
  return true;
}

export function commentGate(opts: {
  viewerId: string;
  authorId: string;
  commentsDisabled: boolean;
  policy: string | null | undefined;
  viewerFollows: boolean;
}): { canComment: boolean; label: string | null } {
  const policy = parseCommentsPolicy(opts.policy);
  if (opts.commentsDisabled || policy === 'off') {
    return { canComment: false, label: '댓글 꺼짐' };
  }
  if (opts.viewerId === opts.authorId) return { canComment: true, label: null };
  if (policy === 'followers' && !opts.viewerFollows) {
    return { canComment: false, label: '팔로워만' };
  }
  return { canComment: true, label: null };
}
