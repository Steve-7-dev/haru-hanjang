/**
 * OAuth login errors use short codes in the redirect URL.
 * The login page maps codes to a fixed Korean allowlist and never shows raw query text.
 */

export const OAUTH_ERROR_FALLBACK = '로그인에 실패했어요. 다시 시도해 주세요.';

export const OAUTH_ERROR_MESSAGES = {
  rate_limited: '시도가 너무 많아요. 잠시 후 다시 시도해 주세요.',
  not_configured: '소셜 로그인이 아직 준비되지 않았어요.',
  cancelled: '로그인이 취소되었어요.',
  expired: '로그인 상태가 만료되었어요. 다시 시도해 주세요.',
  token_exchange: '로그인에 실패했어요. 다시 시도해 주세요.',
  missing_id_token: '로그인에 실패했어요. 다시 시도해 주세요.',
  verify_failed: '로그인에 실패했어요. 다시 시도해 주세요.',
  client_secret: '로그인에 실패했어요. 다시 시도해 주세요.',
  email_conflict:
    '이미 가입된 이메일이에요. 비밀번호로 로그인한 뒤 다시 Google/Apple로 연결해 주세요.',
  account_cap: '가입 가능 인원이 가득 찼어요. 잠시 후 다시 시도해 주세요.',
} as const;

export type OAuthErrorCode = keyof typeof OAUTH_ERROR_MESSAGES;

export function isOAuthErrorCode(value: string): value is OAuthErrorCode {
  return Object.prototype.hasOwnProperty.call(OAUTH_ERROR_MESSAGES, value);
}

/** Always returns a fixed Korean string — never echoes attacker-controlled text. */
export function mapOAuthError(code: string | null | undefined): string | null {
  if (!code) return null;
  if (isOAuthErrorCode(code)) return OAUTH_ERROR_MESSAGES[code];
  return OAUTH_ERROR_FALLBACK;
}
