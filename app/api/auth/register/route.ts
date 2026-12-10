import { cookies } from 'next/headers';

import { hashPassword, newId } from '@/lib/server/crypto';
import { sql } from '@/lib/server/db';
import { issueVerificationEmail, verificationRequired } from '@/lib/server/email/verification';
import { assertCanRegister } from '@/lib/server/limits';
import { clientIp, hitRateLimit } from '@/lib/server/rateLimit';
import {
  createSession,
  publicUser,
  sessionCookieOptions,
} from '@/lib/server/session';
import {
  isValidEmail,
  normalizeEmail,
  normalizeNickname,
  validateNickname,
  validatePassword,
  validatePasswordConfirm,
} from '@/lib/server/validation';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Tight signup caps: open registration must not mint unbounded accounts. */
const IP_LIMIT = 5;
const ACCOUNT_LIMIT = 3;
const WINDOW_MS = 15 * 60 * 1000;

const CONFLICT_MSG = '가입할 수 없어요. 다른 이메일이나 닉네임으로 시도해 주세요.';
const RATE_MSG = '시도가 너무 많아요. 잠시 후 다시 시도해 주세요.';

function conflictResponse() {
  return Response.json({ error: CONFLICT_MSG }, { status: 409 });
}

function rateLimited(retryAfterSec: number) {
  return Response.json(
    { error: RATE_MSG },
    { status: 429, headers: { 'retry-after': String(retryAfterSec) } },
  );
}

export async function POST(request: Request) {
  let body: {
    email?: string;
    password?: string;
    passwordConfirm?: string;
    nickname?: string;
    /** @deprecated Prefer nickname */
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
  const passwordConfirm = body.passwordConfirm;
  const nicknameRaw = body.nickname ?? body.username ?? body.displayName ?? '';

  const ip = clientIp(request);
  const ipHit = await hitRateLimit({
    bucketKey: `auth:register:ip:${ip}`,
    limit: IP_LIMIT,
    windowMs: WINDOW_MS,
  });
  if (!ipHit.ok) return rateLimited(ipHit.retryAfterSec);

  if (isValidEmail(email)) {
    const acctHit = await hitRateLimit({
      bucketKey: `auth:register:email:${email}`,
      limit: ACCOUNT_LIMIT,
      windowMs: WINDOW_MS,
    });
    if (!acctHit.ok) return rateLimited(acctHit.retryAfterSec);
  }

  if (!isValidEmail(email)) {
    return Response.json({ error: '올바른 이메일을 입력해 주세요.' }, { status: 400 });
  }
  const pwdErr = validatePassword(password);
  if (pwdErr) return Response.json({ error: pwdErr }, { status: 400 });
  const confirmErr = validatePasswordConfirm(password, passwordConfirm);
  if (confirmErr) return Response.json({ error: confirmErr }, { status: 400 });
  const nickErr = validateNickname(nicknameRaw);
  if (nickErr) return Response.json({ error: nickErr }, { status: 400 });
  const nickname = normalizeNickname(nicknameRaw);

  const capErr = await assertCanRegister();
  if (capErr) return Response.json({ error: capErr }, { status: 503 });

  // Always check both fields so response shape/timing does not reveal which collided.
  const existingEmail = await sql(`SELECT 1 FROM users WHERE email = $1 LIMIT 1`, [email]);
  const existingNick = await sql(`SELECT 1 FROM users WHERE username = $1 LIMIT 1`, [nickname]);
  if (existingEmail.length || existingNick.length) {
    return conflictResponse();
  }

  const id = newId('u');
  const passwordHash = await hashPassword(password);
  try {
    // username (unique handle) and display_name are both the nickname.
    await sql(
      `INSERT INTO users (id, email, username, display_name, password_hash, auth_provider, email_verified)
       VALUES ($1, $2, $3, $4, $5, 'email', FALSE)`,
      [id, email, nickname, nickname, passwordHash],
    );
  } catch {
    return conflictResponse();
  }

  const { sent } = await issueVerificationEmail({ request, userId: id, email });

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
    username: nickname,
    displayName: nickname,
    bio: '',
    isPrivate: false,
    createdAt: new Date().toISOString(),
    emailVerified: false,
  };

  return Response.json(
    {
      user: publicUser(user),
      verificationRequired: verificationRequired(),
      verificationSent: sent,
    },
    { headers: { 'cache-control': 'private, no-store' } },
  );
}
