import { createAppleClientSecret } from '@/lib/server/oauth/appleSecret';
import {
  assertOAuthRateLimit,
  completeOAuthLogin,
  oauthErrorRedirect,
  readAndClearOAuthCookies,
  safeEqual,
} from '@/lib/server/oauth/finish';
import { appBaseUrl, appleEnv, oauthRedirectUri } from '@/lib/server/oauth/config';
import { verifyAppleIdToken } from '@/lib/server/oauth/verify';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type AppleUserName = {
  firstName?: string;
  lastName?: string;
};

function parseAppleDisplayName(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  try {
    const parsed = JSON.parse(raw) as { name?: AppleUserName };
    const first = parsed.name?.firstName?.trim() ?? '';
    const last = parsed.name?.lastName?.trim() ?? '';
    const full = `${first} ${last}`.trim();
    return full || undefined;
  } catch {
    return undefined;
  }
}

async function handleAppleCallback(request: Request, params: URLSearchParams) {
  const base = appBaseUrl(request);
  const limited = await assertOAuthRateLimit(request);
  if (limited) return oauthErrorRedirect(base, '시도가 너무 많아요.');

  const env = appleEnv();
  if (!env) return oauthErrorRedirect(base, 'Apple 로그인이 설정되지 않았어요.');

  if (params.get('error')) {
    return oauthErrorRedirect(base, 'Apple 로그인이 취소되었어요.');
  }

  const code = params.get('code') ?? '';
  const state = params.get('state') ?? '';
  const idTokenFromForm = params.get('id_token') ?? '';
  const pending = await readAndClearOAuthCookies('apple');
  if (!pending || !safeEqual(state, pending.state)) {
    return oauthErrorRedirect(base, '로그인 상태가 만료되었어요. 다시 시도해 주세요.');
  }

  try {
    let idToken = idTokenFromForm;
    if (!idToken && code) {
      const clientSecret = await createAppleClientSecret();
      if (!clientSecret) {
        return oauthErrorRedirect(base, 'Apple 클라이언트 시크릿을 만들 수 없어요.');
      }
      const tokenRes = await fetch('https://appleid.apple.com/auth/token', {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          code,
          client_id: env.clientId,
          client_secret: clientSecret,
          redirect_uri: oauthRedirectUri(request, 'apple'),
          grant_type: 'authorization_code',
        }),
      });
      if (!tokenRes.ok) {
        return oauthErrorRedirect(base, 'Apple 토큰 교환에 실패했어요.');
      }
      const tokens = (await tokenRes.json()) as { id_token?: string };
      idToken = tokens.id_token ?? '';
    }
    if (!idToken) {
      return oauthErrorRedirect(base, 'Apple id_token이 없어요.');
    }

    const verified = await verifyAppleIdToken({
      idToken,
      clientId: env.clientId,
      nonce: pending.nonce,
    });

    // Name is only present on the very first Apple authorization (form field `user`).
    const displayName = parseAppleDisplayName(params.get('user') ?? undefined);

    return completeOAuthLogin({
      request,
      baseUrl: base,
      profile: {
        provider: 'apple',
        subject: verified.sub,
        email: verified.email,
        emailVerified: verified.emailVerified,
        displayName,
      },
    });
  } catch {
    return oauthErrorRedirect(base, 'Apple 로그인 검증에 실패했어요.');
  }
}

/** Apple uses response_mode=form_post (POST). */
export async function POST(request: Request) {
  const contentType = request.headers.get('content-type') || '';
  let params: URLSearchParams;
  if (contentType.includes('application/x-www-form-urlencoded')) {
    params = new URLSearchParams(await request.text());
  } else {
    const form = await request.formData();
    params = new URLSearchParams();
    form.forEach((value, key) => {
      if (typeof value === 'string') params.set(key, value);
    });
  }
  return handleAppleCallback(request, params);
}

/** Allow GET for local debugging if Apple ever returns query mode. */
export async function GET(request: Request) {
  return handleAppleCallback(request, new URL(request.url).searchParams);
}
