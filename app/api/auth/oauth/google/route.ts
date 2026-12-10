import { cookies } from 'next/headers';

import {
  assertOAuthRateLimit,
  newOAuthNonce,
  newOAuthState,
} from '@/lib/server/oauth/finish';
import {
  googleConfigured,
  googleEnv,
  OAUTH_NONCE_COOKIE,
  OAUTH_PROVIDER_COOKIE,
  OAUTH_STATE_COOKIE,
  oauthCookieOptions,
  oauthRedirectUri,
} from '@/lib/server/oauth/config';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  if (!googleConfigured()) {
    return Response.json({ error: 'Google 로그인이 설정되지 않았어요.' }, { status: 503 });
  }
  const limited = await assertOAuthRateLimit(request);
  if (limited) return limited;

  const env = googleEnv()!;
  const state = newOAuthState();
  const nonce = newOAuthNonce();
  const jar = await cookies();
  const opts = oauthCookieOptions();
  jar.set(OAUTH_STATE_COOKIE, state, opts);
  jar.set(OAUTH_NONCE_COOKIE, nonce, opts);
  jar.set(OAUTH_PROVIDER_COOKIE, 'google', opts);

  const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  url.searchParams.set('client_id', env.clientId);
  url.searchParams.set('redirect_uri', oauthRedirectUri(request, 'google'));
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('scope', 'openid email profile');
  url.searchParams.set('state', state);
  url.searchParams.set('nonce', nonce);
  url.searchParams.set('access_type', 'online');
  url.searchParams.set('prompt', 'select_account');

  return Response.redirect(url.toString(), 302);
}
