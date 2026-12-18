import { cookies } from 'next/headers';

import { verifyPassword } from '@/lib/server/crypto';
import { sql } from '@/lib/server/db';
import { clientIp, hitRateLimit } from '@/lib/server/rateLimit';
import {
  createSession,
  publicUser,
  sessionCookieOptions,
} from '@/lib/server/session';
import { prefsFromRow } from '@/lib/server/userPrefs';
import { isValidEmail, normalizeEmail } from '@/lib/server/validation';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const IP_LIMIT = 20;
const ACCOUNT_LIMIT = 8;
const WINDOW_MS = 15 * 60 * 1000;

export async function POST(request: Request) {
  let body: { email?: string; password?: string };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: '잘못된 요청이에요.' }, { status: 400 });
  }

  const email = normalizeEmail(body.email ?? '');
  const password = body.password ?? '';
  if (!isValidEmail(email) || !password) {
    return Response.json({ error: '이메일 또는 비밀번호가 올바르지 않아요.' }, { status: 401 });
  }

  const ip = clientIp(request);
  const ipHit = await hitRateLimit({
    bucketKey: `auth:login:ip:${ip}`,
    limit: IP_LIMIT,
    windowMs: WINDOW_MS,
  });
  const acctHit = await hitRateLimit({
    bucketKey: `auth:login:email:${email}`,
    limit: ACCOUNT_LIMIT,
    windowMs: WINDOW_MS,
  });
  if (!ipHit.ok || !acctHit.ok) {
    const retry = !ipHit.ok ? ipHit.retryAfterSec : acctHit.ok ? 60 : acctHit.retryAfterSec;
    return Response.json(
      { error: '시도가 너무 많아요. 잠시 후 다시 시도해 주세요.' },
      { status: 429, headers: { 'retry-after': String(retry) } },
    );
  }

  const rows = await sql<{
    id: string;
    email: string;
    username: string;
    display_name: string;
    bio: string;
    is_private: boolean;
    created_at: string;
    password_hash: string | null;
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
    `SELECT id, email, username, display_name, bio, is_private, created_at::text, password_hash,
            COALESCE(auth_provider, 'email') AS auth_provider,
            COALESCE(email_verified, FALSE) AS email_verified,
            COALESCE(comments_policy, 'everyone') AS comments_policy,
            COALESCE(hide_like_counts, FALSE) AS hide_like_counts,
            COALESCE(notify_likes, TRUE) AS notify_likes,
            COALESCE(notify_comments, TRUE) AS notify_comments,
            COALESCE(notify_follows, TRUE) AS notify_follows,
            COALESCE(notify_reminder, TRUE) AS notify_reminder,
            COALESCE(reminder_hour, 21) AS reminder_hour,
            avatar_media_id
     FROM users WHERE email = $1 LIMIT 1`,
    [email],
  );
  const row = rows[0];
  if (!row || !row.password_hash || !(await verifyPassword(password, row.password_hash))) {
    return Response.json({ error: '이메일 또는 비밀번호가 올바르지 않아요.' }, { status: 401 });
  }

  const token = await createSession(row.id);
  const jar = await cookies();
  const cookie = sessionCookieOptions(token);
  jar.set(cookie.name, cookie.value, {
    httpOnly: cookie.httpOnly,
    secure: cookie.secure,
    sameSite: cookie.sameSite,
    path: cookie.path,
    maxAge: cookie.maxAge,
  });

  const authProvider: 'email' | 'google' | 'apple' =
    row.auth_provider === 'google' || row.auth_provider === 'apple' ? row.auth_provider : 'email';
  const user = {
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

  return Response.json(
    { user: publicUser(user) },
    { headers: { 'cache-control': 'private, no-store' } },
  );
}
