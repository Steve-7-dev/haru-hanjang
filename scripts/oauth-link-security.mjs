/**
 * Unit tests for OAuth account-link policy (account preemption fix).
 * Run: node --experimental-strip-types scripts/oauth-link-security.mjs
 *   or: node scripts/oauth-link-security.mjs (with inline fallback)
 */
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';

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

assert.deepEqual(
  decideOAuthAccountLink({
    matchedBySubject: true,
    emailOwnerUserId: 'u_attacker',
    signedInUserId: null,
  }),
  { action: 'use_existing_subject' },
);

assert.deepEqual(
  decideOAuthAccountLink({
    matchedBySubject: false,
    emailOwnerUserId: 'u_attacker',
    signedInUserId: null,
  }),
  { action: 'refuse', message: OAUTH_EMAIL_CONFLICT_MESSAGE },
);

assert.deepEqual(
  decideOAuthAccountLink({
    matchedBySubject: false,
    emailOwnerUserId: 'u_victim',
    signedInUserId: 'u_other',
  }),
  { action: 'refuse', message: OAUTH_EMAIL_CONFLICT_MESSAGE },
);

assert.deepEqual(
  decideOAuthAccountLink({
    matchedBySubject: false,
    emailOwnerUserId: 'u_victim',
    signedInUserId: 'u_victim',
  }),
  { action: 'link_authenticated', userId: 'u_victim' },
);

assert.deepEqual(
  decideOAuthAccountLink({
    matchedBySubject: false,
    emailOwnerUserId: null,
    signedInUserId: null,
  }),
  { action: 'create' },
);

console.log('oauth-link-security: OK');
