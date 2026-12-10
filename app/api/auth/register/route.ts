import { cookies } from 'next/headers';

import { hashPassword, newId } from '@/lib/server/crypto';
import { sql } from '@/lib/server/db';
import { clientIp, hitRateLimit } from '@/lib/server/rateLimit';
import {
  createSession,
  publicUser,
  sessionCookieOptions,
} from '@/lib/server/session';
import {
  clampText,
  isValidEmail,
  MAX_DISPLAY_NAME_LEN,
  normalizeEmail,
  normalizeUsername,
  validatePassword,
  validateUsername,
} from '@/lib/server/validation';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const IP_LIMIT = 10;
const ACCOUNT_LIMIT = 5;
const WINDOW_MS = 15 * 60 * 1000;

export async function POST(request: Request) {
  let body: {
    email?: string;
    password?: string;
    username?: string;
    displayName?: string;
  };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: '잘못된 요청이에요.' }, { status: 400 });
  }

  const email = normalizeEmail(body.email ?? '');
  const password = body.password ?? '';
  const usernameRaw = body.username ?? '';
  const displayNameRaw = body.displayName ?? '';

  const ip = clientIp(request);
  const ipHit = await hitRateLimit({
    bucketKey: `auth:register:ip:${ip}`,
    limit: IP_LIMIT,
    windowMs: WINDOW_MS,
  });
  if (isValidEmail(email)) {
    const acctHit = await hitRateLimit({
      bucketKey: `auth:register:email:${email}`,
      limit: ACCOUNT_LIMIT,
      windowMs: WINDOW_MS,
    });
    if (!acctHit.ok) {
      return Response.json(
        { error: '시도가 너무 많아요. 잠시 후 다시 시도해 주세요.' },
        { status: 429, headers: { 'retry-after': String(acctHit.retryAfterSec) } },
      );
    }
  }
  if (!ipHit.ok) {
    return Response.json(
      { error: '시도가 너무 많아요. 잠시 후 다시 시도해 주세요.' },
      { status: 429, headers: { 'retry-after': String(ipHit.retryAfterSec) } },
    );
  }

  if (!isValidEmail(email)) {
    return Response.json({ error: '올바른 이메일을 입력해 주세요.' }, { status: 400 });
  }
  const pwdErr = validatePassword(password);
  if (pwdErr) return Response.json({ error: pwdErr }, { status: 400 });
  const uErr = validateUsername(usernameRaw);
  if (uErr) return Response.json({ error: uErr }, { status: 400 });
  const username = normalizeUsername(usernameRaw);
  const displayName = clampText(displayNameRaw || username, MAX_DISPLAY_NAME_LEN) || username;

  const existingEmail = await sql(`SELECT 1 FROM users WHERE email = $1 LIMIT 1`, [email]);
  if (existingEmail.length) {
    return Response.json({ error: '이미 가입된 이메일이에요.' }, { status: 409 });
  }
  const existingUser = await sql(`SELECT 1 FROM users WHERE username = $1 LIMIT 1`, [username]);
  if (existingUser.length) {
    return Response.json({ error: '이미 쓰는 유저네임이에요.' }, { status: 409 });
  }

  const id = newId('u');
  const passwordHash = await hashPassword(password);
  // email_verified stays false until a future verification flow proves ownership.
  // Unverified rows must not auto-link to later Google/Apple logins.
  await sql(
    `INSERT INTO users (id, email, username, display_name, password_hash, auth_provider, email_verified)
     VALUES ($1, $2, $3, $4, $5, 'email', FALSE)`,
    [id, email, username, displayName, passwordHash],
  );

  const token = await createSession(id);
  const jar = await cookies();
  const cookie = sessionCookieOptions(token);
  jar.set(cookie.name, cookie.value, {
    httpOnly: cookie.httpOnly,
    secure: cookie.secure,
    sameSite: cookie.sameSite,
    path: cookie.path,
    maxAge: cookie.maxAge,
  });

  const user = {
    id,
    email,
    username,
    displayName,
    bio: '',
    isPrivate: false,
    createdAt: new Date().toISOString(),
  };

  return Response.json(
    { user: publicUser(user) },
    { headers: { 'cache-control': 'private, no-store' } },
  );
}
