/**
 * OAuth account resolution policy (no DB).
 *
 * Never auto-attach a Google/Apple identity to an existing email/password
 * (or any other) account solely because the provider email matches — that
 * enables account preemption when registration does not prove email ownership.
 *
 * Linking by email is allowed only when the matching user is already signed in.
 */

export const OAUTH_EMAIL_CONFLICT_MESSAGE =
  '이미 가입된 이메일이에요. 비밀번호로 로그인한 뒤 다시 Google/Apple로 연결해 주세요.';

export type OAuthLinkDecision =
  | { action: 'use_existing_subject' }
  | { action: 'link_authenticated'; userId: string }
  | { action: 'create' }
  | { action: 'refuse'; message: string };

export function decideOAuthAccountLink(input: {
  matchedBySubject: boolean;
  /** Existing user that owns the verified OAuth email, if any. */
  emailOwnerUserId: string | null;
  /** Current session user id, if any. */
  signedInUserId: string | null;
}): OAuthLinkDecision {
  if (input.matchedBySubject) return { action: 'use_existing_subject' };

  if (input.emailOwnerUserId) {
    if (input.signedInUserId && input.signedInUserId === input.emailOwnerUserId) {
      return { action: 'link_authenticated', userId: input.emailOwnerUserId };
    }
    return { action: 'refuse', message: OAUTH_EMAIL_CONFLICT_MESSAGE };
  }

  return { action: 'create' };
}
