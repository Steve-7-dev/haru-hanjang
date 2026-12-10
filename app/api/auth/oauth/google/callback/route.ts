import {
  assertOAuthRateLimit,
  completeOAuthLogin,
  oauthErrorRedirect,
  readAndClearOAuthCookies,
  safeEqual,
} from '@/lib/server/oauth/finish';
import { appBaseUrl, googleEnv, oauthRedirectUri } from '@/lib/server/oauth/config';
import { verifyGoogleIdToken } from '@/lib/server/oauth/verify';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const base = appBaseUrl(request);
  const limited = await assertOAuthRateLimit(request);
  if (limited) return oauthErrorRedirect(base, 'rate_limited');

  const env = googleEnv();
  if (!env) return oauthErrorRedirect(base, 'not_configured');

  const url = new URL(request.url);
  const err = url.searchParams.get('error');
  if (err) return oauthErrorRedirect(base, 'cancelled');

  const code = url.searchParams.get('code') ?? '';
  const state = url.searchParams.get('state') ?? '';
  const pending = await readAndClearOAuthCookies('google');
  if (!code || !pending || !safeEqual(state, pending.state)) {
    return oauthErrorRedirect(base, 'expired');
  }

  try {
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: env.clientId,
        client_secret: env.clientSecret,
        redirect_uri: oauthRedirectUri(request, 'google'),
        grant_type: 'authorization_code',
      }),
    });
    if (!tokenRes.ok) {
      return oauthErrorRedirect(base, 'token_exchange');
    }
    const tokens = (await tokenRes.json()) as { id_token?: string };
    if (!tokens.id_token) {
      return oauthErrorRedirect(base, 'missing_id_token');
    }

    const verified = await verifyGoogleIdToken({
      idToken: tokens.id_token,
      clientId: env.clientId,
      nonce: pending.nonce,
    });

    return completeOAuthLogin({
      request,
      baseUrl: base,
      profile: {
        provider: 'google',
        subject: verified.sub,
        email: verified.email,
        emailVerified: verified.emailVerified,
        // Nickname only — provider given names are ignored.
      },
    });
  } catch {
    return oauthErrorRedirect(base, 'verify_failed');
  }
}
