import { cookies } from 'next/headers';

import { hashToken, newId, newSessionToken } from './crypto';
import { sql } from './db';
import { avatarUrl } from './avatar';
import { prefsFromRow, type UserPrefs } from './userPrefs';

export const SESSION_COOKIE = 'odos_session';
const SESSION_DAYS = 30;

type SessionUser = {
  id: string;
  email: string;
  username: string;
  displayName: string;
  bio: string;
  isPrivate: boolean;
  createdAt: string;
  authProvider?: 'email' | 'google' | 'apple';
  emailVerified?: boolean;
  avatarMediaId?: string | null;
} & Partial<UserPrefs>;

export async function createSession(userId: string): Promise<string> {
  const token = newSessionToken();
  const tokenHash = hashToken(token);
  const id = newId('s');
  const expires = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  await sql(
    `INSERT INTO sessions (id, user_id, token_hash, expires_at) VALUES ($1, $2, $3, $4)`,
    [id, userId, tokenHash, expires.toISOString()],
  );
  return token;
}

export function sessionCookieOptions(token: string) {
  return {
    name: SESSION_COOKIE,
    value: token,
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax' as const,
    path: '/',
    maxAge: SESSION_DAYS * 24 * 60 * 60,
  };
}

export async function destroySession(token: string | undefined): Promise<void> {
  if (!token) return;
  await sql(`DELETE FROM sessions WHERE token_hash = $1`, [hashToken(token)]);
}

export async function getSessionUser(): Promise<SessionUser | null> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const rows = await sql<{
    id: string;
    email: string;
    username: string;
    display_name: string;
    bio: string;
    is_private: boolean;
    created_at: string;
    auth_provider: string | null;
    email_verified: boolean;
    comments_policy: string | null;
    hide_like_counts: boolean | null;
    notify_likes: boolean | null;
    notify_comments: boolean | null;
    notify_follows: boolean | null;
    notify_reminder: boolean | null;
    reminder_hour: number | null;
    avatar_media_id: string | null;
  }>(
    `SELECT u.id, u.email, u.username, u.display_name, u.bio, u.is_private, u.created_at::text,
            COALESCE(u.auth_provider, 'email') AS auth_provider,
            COALESCE(u.email_verified, FALSE) AS email_verified,
            COALESCE(u.comments_policy, 'everyone') AS comments_policy,
            COALESCE(u.hide_like_counts, FALSE) AS hide_like_counts,
            COALESCE(u.notify_likes, TRUE) AS notify_likes,
            COALESCE(u.notify_comments, TRUE) AS notify_comments,
            COALESCE(u.notify_follows, TRUE) AS notify_follows,
            COALESCE(u.notify_reminder, TRUE) AS notify_reminder,
            COALESCE(u.reminder_hour, 21) AS reminder_hour,
            u.avatar_media_id
     FROM sessions s
     JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = $1 AND s.expires_at > NOW()`,
    [hashToken(token)],
  );
  const row = rows[0];
  if (!row) return null;
  const authProvider =
    row.auth_provider === 'google' || row.auth_provider === 'apple' ? row.auth_provider : 'email';
  return {
    id: row.id,
    email: row.email,
    username: row.username,
    displayName: row.display_name,
    bio: row.bio,
    isPrivate: row.is_private,
    createdAt: row.created_at,
    authProvider,
    emailVerified: Boolean(row.email_verified),
    avatarMediaId: row.avatar_media_id,
    ...prefsFromRow(row),
  };
}

export async function requireUser(): Promise<SessionUser | Response> {
  const user = await getSessionUser();
  if (!user) {
    return Response.json({ error: '로그인이 필요해요.' }, { status: 401 });
  }
  return user;
}

export function publicUser(u: SessionUser) {
  const authProvider =
    u.authProvider === 'google' || u.authProvider === 'apple' ? u.authProvider : 'email';
  const nickname = (u.displayName || u.username || '').trim() || u.username;
  const prefs = prefsFromRow({
    comments_policy: u.commentsPolicy,
    hide_like_counts: u.hideLikeCounts,
    notify_likes: u.notifyLikes,
    notify_comments: u.notifyComments,
    notify_follows: u.notifyFollows,
    notify_reminder: u.notifyReminder,
    reminder_hour: u.reminderHour,
  });
  return {
    id: u.id,
    email: u.email,
    username: u.username,
    displayName: nickname,
    nickname,
    bio: u.bio,
    isPrivate: u.isPrivate,
    createdAt: u.createdAt,
    avatarUri: avatarUrl(u.id, u.avatarMediaId),
    authProvider: authProvider as 'email' | 'google' | 'apple',
    emailVerified: Boolean(u.emailVerified),
    ...prefs,
  };
}
