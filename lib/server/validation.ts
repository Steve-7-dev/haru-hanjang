export const MIN_PASSWORD_LEN = 8;
export const MAX_PASSWORD_LEN = 128;
/** Nickname is the unique handle + display name. */
export const MIN_NICKNAME_LEN = 2;
export const MAX_NICKNAME_LEN = 20;
/** @deprecated Prefer MIN_NICKNAME_LEN */
export const MIN_USERNAME_LEN = MIN_NICKNAME_LEN;
/** @deprecated Prefer MAX_NICKNAME_LEN */
export const MAX_USERNAME_LEN = MAX_NICKNAME_LEN;
export const MAX_DISPLAY_NAME_LEN = MAX_NICKNAME_LEN;
export const MAX_BIO_LEN = 150;
export const MAX_CAPTION_LEN = 2200;
export const MAX_COMMENT_LEN = 500;
export const MAX_IMAGE_BYTES = 4 * 1024 * 1024;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
/** Hangul syllables + Latin + digits + . _ */
const NICKNAME_CHAR_RE = /^[0-9A-Za-z._가-힣]+$/;

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function isValidEmail(email: string): boolean {
  const e = normalizeEmail(email);
  return e.length <= 254 && EMAIL_RE.test(e);
}

/** Trim spaces, lowercase Latin; keep Hangul as-is. */
export function normalizeNickname(raw: string): string {
  const trimmed = raw.trim().replace(/\s+/g, '');
  let out = '';
  for (const ch of trimmed) {
    out += /[A-Z]/.test(ch) ? ch.toLowerCase() : ch;
  }
  return out;
}

/** @deprecated Prefer normalizeNickname */
export function normalizeUsername(username: string): string {
  return normalizeNickname(username);
}

export function validatePassword(password: string): string | null {
  if (password.length < MIN_PASSWORD_LEN) {
    return `비밀번호는 ${MIN_PASSWORD_LEN}자 이상이어야 해요.`;
  }
  if (password.length > MAX_PASSWORD_LEN) {
    return `비밀번호는 ${MAX_PASSWORD_LEN}자 이하여야 해요.`;
  }
  return null;
}

export const ERR_PASSWORD_MISMATCH = '비밀번호가 일치하지 않아요.';

export function validatePasswordConfirm(
  password: string,
  passwordConfirm: string | undefined | null,
): string | null {
  if (passwordConfirm == null || password !== passwordConfirm) {
    return ERR_PASSWORD_MISMATCH;
  }
  return null;
}

export function validateNickname(raw: string): string | null {
  const n = normalizeNickname(raw);
  if (n.length < MIN_NICKNAME_LEN) {
    return `닉네임은 ${MIN_NICKNAME_LEN}자 이상이어야 해요.`;
  }
  if (n.length > MAX_NICKNAME_LEN) {
    return `닉네임은 ${MAX_NICKNAME_LEN}자 이하여야 해요.`;
  }
  if (!NICKNAME_CHAR_RE.test(n)) {
    return '닉네임은 한글, 영문, 숫자와 . _ 만 사용할 수 있어요.';
  }
  return null;
}

/** @deprecated Prefer validateNickname */
export function validateUsername(username: string): string | null {
  return validateNickname(username);
}

export function clampText(text: string, max: number): string {
  return text.trim().slice(0, max);
}
