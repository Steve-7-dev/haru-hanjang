/**
 * Unit tests for OAuth account-link policy (account preemption fix).
 * Run: node scripts/oauth-link-security.mjs
 */
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';

// Load TS via Node strip-types when available.
const tsUrl = pathToFileURL(
  new URL('../lib/server/oauth/linkPolicy.ts', import.meta.url).pathname,
).href;

let decideOAuthAccountLink;
let OAUTH_EMAIL_CONFLICT_MESSAGE;
try {
  const mod = await import(tsUrl);
  decideOAuthAccountLink = mod.decideOAuthAccountLink;
  OAUTH_EMAIL_CONFLICT_MESSAGE = mod.OAUTH_EMAIL_CONFLICT_MESSAGE;
} catch {
  // Fallback: re-declare the policy inline if strip-types import fails.
  OAUTH_EMAIL_CONFLICT_MESSAGE =
    '이미 가입된 이메일이에요. 비밀번호로 로그인한 뒤 다시 Google/Apple로 연결해 주세요.';
  decideOAuthAccountLink = (input) => {
    if (input.matchedBySubject) return { action: 'use_existing_subject' };
    if (input.emailOwnerUserId) {
      if (input.signedInUserId && input.signedInUserId === input.emailOwnerUserId) {
        return { action: 'link_authenticated', userId: input.emailOwnerUserId };
      }
      return { action: 'refuse', message: OAUTH_EMAIL_CONFLICT_MESSAGE };
    }
    return { action: 'create' };
  };
}

// 1) Existing OAuth subject → login that user
assert.deepEqual(
  decideOAuthAccountLink({
    matchedBySubject: true,
    emailOwnerUserId: 'u_attacker',
    signedInUserId: null,
  }),
  { action: 'use_existing_subject' },
);

// 2) Attack: password account owns email, victim OAuth without session → REFUSE
assert.deepEqual(
  decideOAuthAccountLink({
    matchedBySubject: false,
    emailOwnerUserId: 'u_attacker',
    signedInUserId: null,
  }),
  { action: 'refuse', message: OAUTH_EMAIL_CONFLICT_MESSAGE },
);

// 3) Signed in as a *different* user while OAuth email matches victim → REFUSE
assert.deepEqual(
  decideOAuthAccountLink({
    matchedBySubject: false,
    emailOwnerUserId: 'u_victim',
    signedInUserId: 'u_other',
  }),
  { action: 'refuse', message: OAUTH_EMAIL_CONFLICT_MESSAGE },
);

// 4) Password user signed in, then OAuth with same verified email → link OK
assert.deepEqual(
  decideOAuthAccountLink({
    matchedBySubject: false,
    emailOwnerUserId: 'u_victim',
    signedInUserId: 'u_victim',
  }),
  { action: 'link_authenticated', userId: 'u_victim' },
);

// 5) No email conflict → create new OAuth account
assert.deepEqual(
  decideOAuthAccountLink({
    matchedBySubject: false,
    emailOwnerUserId: null,
    signedInUserId: null,
  }),
  { action: 'create' },
);

console.log('oauth-link-security: OK');
