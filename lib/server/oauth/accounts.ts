import { newId } from '@/lib/server/crypto';
import { sql } from '@/lib/server/db';
import {
  clampText,
  isValidEmail,
  MAX_DISPLAY_NAME_LEN,
  normalizeEmail,
  normalizeUsername,
} from '@/lib/server/validation';

import type { OAuthProvider } from './config';
import { decideOAuthAccountLink, OAUTH_EMAIL_CONFLICT_MESSAGE } from './linkPolicy';

export { OAUTH_EMAIL_CONFLICT_MESSAGE };

export type OAuthProfile = {
  provider: OAuthProvider;
  subject: string;
  email?: string;
  emailVerified: boolean;
  /** Apple sends given/family name only on the first authorization. */
  displayName?: string;
};

export class OAuthAccountConflictError extends Error {
  constructor(message: string = OAUTH_EMAIL_CONFLICT_MESSAGE) {
    super(message);
    this.name = 'OAuthAccountConflictError';
  }
}

type DbUser = {
  id: string;
  email: string;
  username: string;
  display_name: string;
  bio: string;
  is_private: boolean;
  created_at: string;
  auth_provider: string;
};

function isApplePrivateRelay(email: string): boolean {
  return email.endsWith('@privaterelay.appleid.com');
}

async function uniqueUsername(seed: string): Promise<string> {
  let base = normalizeUsername(seed);
  if (base.length < 3) base = `user${base}`;
  if (base.length > 24) base = base.slice(0, 24);
  for (let i = 0; i < 12; i++) {
    const candidate = i === 0 ? base : `${base}${Math.floor(Math.random() * 9000 + 1000)}`;
    const taken = await sql(`SELECT 1 FROM users WHERE username = $1 LIMIT 1`, [candidate]);
    if (!taken.length) return candidate;
  }
  return `user${newId('u').slice(-10)}`;
}

function usernameSeed(profile: OAuthProfile): string {
  if (profile.displayName) {
    return profile.displayName.replace(/\s+/g, '').slice(0, 20) || 'user';
  }
  if (profile.email && !isApplePrivateRelay(profile.email)) {
    return profile.email.split('@')[0] || 'user';
  }
  return `${profile.provider}${profile.subject.slice(0, 8)}`;
}

async function linkIdentity(userId: string, profile: OAuthProfile): Promise<void> {
  const email = profile.email ? normalizeEmail(profile.email) : null;
  await sql(
    `INSERT INTO oauth_identities (id, user_id, provider, subject, email, email_verified)
     VALUES ($1, $2, $3, $4, $5, $6)
     ON CONFLICT (provider, subject) DO UPDATE
     SET email = COALESCE(EXCLUDED.email, oauth_identities.email),
         email_verified = EXCLUDED.email_verified OR oauth_identities.email_verified`,
    [newId('oi'), userId, profile.provider, profile.subject, email, profile.emailVerified],
  );
}

async function maybeApplyDisplayName(user: DbUser, profile: OAuthProfile): Promise<DbUser> {
  if (!profile.displayName) return user;
  const next = clampText(profile.displayName, MAX_DISPLAY_NAME_LEN);
  if (next && (user.display_name === user.username || !user.display_name)) {
    await sql(`UPDATE users SET display_name = $1 WHERE id = $2`, [next, user.id]);
    return { ...user, display_name: next };
  }
  return user;
}

/**
 * Find or create a user for a verified OAuth identity.
 *
 * Identity is keyed by (provider, subject). Email match alone never attaches
 * OAuth to an existing account — that requires an authenticated session for
 * the same user (signedInUserId). Apple private-relay emails are accepted.
 */
export async function resolveOAuthUser(
  profile: OAuthProfile,
  opts?: { signedInUserId?: string | null },
): Promise<DbUser> {
  const signedInUserId = opts?.signedInUserId ?? null;

  const bySubject = await sql<DbUser>(
    `SELECT u.id, u.email, u.username, u.display_name, u.bio, u.is_private, u.created_at::text,
            COALESCE(u.auth_provider, 'email') AS auth_provider
     FROM oauth_identities oi
     JOIN users u ON u.id = oi.user_id
     WHERE oi.provider = $1 AND oi.subject = $2
     LIMIT 1`,
    [profile.provider, profile.subject],
  );

  const emailRaw = profile.email ? normalizeEmail(profile.email) : '';
  const verifiedEmail = Boolean(emailRaw) && profile.emailVerified && isValidEmail(emailRaw);

  let emailOwnerUserId: string | null = null;
  let emailOwner: DbUser | null = null;
  if (verifiedEmail) {
    const byEmail = await sql<DbUser>(
      `SELECT id, email, username, display_name, bio, is_private, created_at::text,
              COALESCE(auth_provider, 'email') AS auth_provider
       FROM users WHERE email = $1 LIMIT 1`,
      [emailRaw],
    );
    if (byEmail[0]) {
      emailOwner = byEmail[0];
      emailOwnerUserId = byEmail[0].id;
    }
  }

  const decision = decideOAuthAccountLink({
    matchedBySubject: Boolean(bySubject[0]),
    emailOwnerUserId,
    signedInUserId,
  });

  if (decision.action === 'use_existing_subject') {
    const user = await maybeApplyDisplayName(bySubject[0]!, profile);
    await linkIdentity(user.id, profile);
    return user;
  }

  if (decision.action === 'refuse') {
    throw new OAuthAccountConflictError(decision.message);
  }

  if (decision.action === 'link_authenticated') {
    const user = await maybeApplyDisplayName(emailOwner!, profile);
    await linkIdentity(user.id, profile);
    return user;
  }

  // Create a new OAuth-only account. Prefer verified email; otherwise synthesize.
  let email = verifiedEmail ? emailRaw : '';
  if (!email) {
    email = `${profile.provider}.${profile.subject}@oauth.local`;
  }

  const username = await uniqueUsername(usernameSeed(profile));
  const displayName =
    clampText(profile.displayName || username, MAX_DISPLAY_NAME_LEN) || username;
  const id = newId('u');

  try {
    await sql(
      `INSERT INTO users (id, email, username, display_name, password_hash, auth_provider)
       VALUES ($1, $2, $3, $4, NULL, $5)`,
      [id, email, username, displayName, profile.provider],
    );
  } catch {
    // Unique email race: never attach to the other row — use subject-scoped email.
    email = `${profile.provider}.${profile.subject}@oauth.local`;
    await sql(
      `INSERT INTO users (id, email, username, display_name, password_hash, auth_provider)
       VALUES ($1, $2, $3, $4, NULL, $5)`,
      [id, email, username, displayName, profile.provider],
    );
  }

  await linkIdentity(id, profile);

  return {
    id,
    email,
    username,
    display_name: displayName,
    bio: '',
    is_private: false,
    created_at: new Date().toISOString(),
    auth_provider: profile.provider,
  };
}

export function toSessionShape(user: DbUser) {
  return {
    id: user.id,
    email: user.email,
    username: user.username,
    displayName: user.display_name,
    bio: user.bio,
    isPrivate: user.is_private,
    createdAt: user.created_at,
    authProvider: (user.auth_provider === 'google' || user.auth_provider === 'apple'
      ? user.auth_provider
      : 'email') as 'email' | 'google' | 'apple',
  };
}
