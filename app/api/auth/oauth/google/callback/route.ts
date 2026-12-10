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
  if (limited) return oauthErrorRedirect(base, '시도가 너무 많아요.');

  const env = googleEnv();
  if (!env) return oauthErrorRedirect(base, 'Google 로그인이 설정되지 않았어요.');

  const url = new URL(request.url);
  const err = url.searchParams.get('error');
  if (err) return oauthErrorRedirect(base, 'Google 로그인이 취소되었어요.');

  const code = url.searchParams.get('code') ?? '';
  const state = url.searchParams.get('state') ?? '';
  const pending = await readAndClearOAuthCookies('google');
  if (!code || !pending || !safeEqual(state, pending.state)) {
    return oauthErrorRedirect(base, '로그인 상태가 만료되었어요. 다시 시도해 주세요.');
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
      return oauthErrorRedirect(base, 'Google 토큰 교환에 실패했어요.');
    }
    const tokens = (await tokenRes.json()) as { id_token?: string };
    if (!tokens.id_token) {
      return oauthErrorRedirect(base, 'Google id_token이 없어요.');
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
        displayName: verified.name,
      },
    });
  } catch {
    return oauthErrorRedirect(base, 'Google 로그인 검증에 실패했어요.');
  }
}
