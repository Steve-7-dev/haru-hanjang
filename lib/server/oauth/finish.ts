import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

import { cookies } from 'next/headers';

import { clientIp, hitRateLimit } from '@/lib/server/rateLimit';
import {
  createSession,
  getSessionUser,
  sessionCookieOptions,
} from '@/lib/server/session';

import {
  OAuthAccountCapError,
  OAuthAccountConflictError,
  resolveOAuthUser,
  type OAuthProfile,
} from './accounts';
import {
  OAUTH_NONCE_COOKIE,
  OAUTH_PROVIDER_COOKIE,
  OAUTH_STATE_COOKIE,
  type OAuthProvider,
} from './config';

const WINDOW_MS = 15 * 60 * 1000;
const IP_LIMIT = 30;

export function newOAuthState(): string {
  return randomBytes(24).toString('base64url');
}

export function newOAuthNonce(): string {
  return randomBytes(24).toString('base64url');
}

/** Google/Apple expect the raw nonce in the auth request and its hash (or raw) in id_token.
 *  We send the raw nonce; providers echo it (Google) or may hash — we store raw and compare. */
export function hashNonce(nonce: string): string {
  return createHash('sha256').update(nonce).digest('hex');
}

export function safeEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ba.length !== bb.length) return false;
  return timingSafeEqual(ba, bb);
}

export async function assertOAuthRateLimit(request: Request): Promise<Response | null> {
  const ip = clientIp(request);
  const hit = await hitRateLimit({
    bucketKey: `auth:oauth:ip:${ip}`,
    limit: IP_LIMIT,
    windowMs: WINDOW_MS,
  });
  if (!hit.ok) {
    return Response.json(
      { error: '시도가 너무 많아요. 잠시 후 다시 시도해 주세요.' },
      { status: 429, headers: { 'retry-after': String(hit.retryAfterSec) } },
    );
  }
  return null;
}

export async function readAndClearOAuthCookies(expectedProvider: OAuthProvider): Promise<{
  state: string;
  nonce: string;
} | null> {
  const jar = await cookies();
  const state = jar.get(OAUTH_STATE_COOKIE)?.value;
  const nonce = jar.get(OAUTH_NONCE_COOKIE)?.value;
  const provider = jar.get(OAUTH_PROVIDER_COOKIE)?.value;
  jar.delete(OAUTH_STATE_COOKIE);
  jar.delete(OAUTH_NONCE_COOKIE);
  jar.delete(OAUTH_PROVIDER_COOKIE);
  if (!state || !nonce || provider !== expectedProvider) return null;
  return { state, nonce };
}

export function oauthErrorRedirect(
  baseUrl: string,
  code:
    | 'rate_limited'
    | 'not_configured'
    | 'cancelled'
    | 'expired'
    | 'token_exchange'
    | 'missing_id_token'
    | 'verify_failed'
    | 'client_secret'
    | 'email_conflict'
    | 'account_cap',
): Response {
  const url = new URL('/login', baseUrl);
  // Codes only — login UI maps to a fixed Korean allowlist and never renders raw query text.
  url.searchParams.set('oauth_error', code);
  return Response.redirect(url.toString(), 303);
}

export async function completeOAuthLogin(opts: {
  request: Request;
  baseUrl: string;
  profile: OAuthProfile;
}): Promise<Response> {
  const sessionUser = await getSessionUser();
  try {
    const user = await resolveOAuthUser(opts.profile, {
      signedInUserId: sessionUser?.id ?? null,
    });
    const token = await createSession(user.id);
    const jar = await cookies();
    const cookie = sessionCookieOptions(token);
    jar.set(cookie.name, cookie.value, {
      httpOnly: cookie.httpOnly,
      secure: cookie.secure,
      sameSite: cookie.sameSite,
      path: cookie.path,
      maxAge: cookie.maxAge,
    });

    const dest = new URL('/feed', opts.baseUrl).toString();
    return Response.redirect(dest, 303);
  } catch (err) {
    if (err instanceof OAuthAccountConflictError) {
      return oauthErrorRedirect(opts.baseUrl, 'email_conflict');
    }
    if (err instanceof OAuthAccountCapError) {
      return oauthErrorRedirect(opts.baseUrl, 'account_cap');
    }
    throw err;
  }
}
