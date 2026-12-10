import { cookies } from 'next/headers';

import {
  assertOAuthRateLimit,
  newOAuthNonce,
  newOAuthState,
} from '@/lib/server/oauth/finish';
import {
  appleConfigured,
  appleEnv,
  OAUTH_NONCE_COOKIE,
  OAUTH_PROVIDER_COOKIE,
  OAUTH_STATE_COOKIE,
  oauthCookieOptions,
  oauthRedirectUri,
} from '@/lib/server/oauth/config';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  if (!appleConfigured()) {
    return Response.json({ error: 'Apple 로그인이 설정되지 않았어요.' }, { status: 503 });
  }
  const limited = await assertOAuthRateLimit(request);
  if (limited) return limited;

  const env = appleEnv()!;
  const state = newOAuthState();
  const nonce = newOAuthNonce();
  const jar = await cookies();
  const opts = oauthCookieOptions();
  jar.set(OAUTH_STATE_COOKIE, state, opts);
  jar.set(OAUTH_NONCE_COOKIE, nonce, opts);
  jar.set(OAUTH_PROVIDER_COOKIE, 'apple', opts);

  const url = new URL('https://appleid.apple.com/auth/authorize');
  url.searchParams.set('client_id', env.clientId);
  url.searchParams.set('redirect_uri', oauthRedirectUri(request, 'apple'));
  url.searchParams.set('response_type', 'code id_token');
  url.searchParams.set('response_mode', 'form_post');
  url.searchParams.set('scope', 'name email');
  url.searchParams.set('state', state);
  url.searchParams.set('nonce', nonce);

  return Response.redirect(url.toString(), 302);
}
