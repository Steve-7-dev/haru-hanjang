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

export type OAuthProfile = {
  provider: OAuthProvider;
  subject: string;
  email?: string;
  emailVerified: boolean;
  /** Apple sends given/family name only on the first authorization. */
  displayName?: string;
};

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

/**
 * Find or create a user for a verified OAuth identity.
 * Safely links when a verified email matches an existing account.
 * Apple private-relay emails are accepted; identity is always keyed by (provider, sub).
 */
export async function resolveOAuthUser(profile: OAuthProfile): Promise<DbUser> {
  const bySubject = await sql<DbUser>(
    `SELECT u.id, u.email, u.username, u.display_name, u.bio, u.is_private, u.created_at::text, u.auth_provider
     FROM oauth_identities oi
     JOIN users u ON u.id = oi.user_id
     WHERE oi.provider = $1 AND oi.subject = $2
     LIMIT 1`,
    [profile.provider, profile.subject],
  );
  if (bySubject[0]) {
    const user = bySubject[0];
    // Apple name is only present on first authorize — apply if we still have a placeholder.
    if (profile.displayName) {
      const next = clampText(profile.displayName, MAX_DISPLAY_NAME_LEN);
      if (next && (user.display_name === user.username || !user.display_name)) {
        await sql(`UPDATE users SET display_name = $1 WHERE id = $2`, [next, user.id]);
        user.display_name = next;
      }
    }
    await linkIdentity(user.id, profile);
    return user;
  }

  const emailRaw = profile.email ? normalizeEmail(profile.email) : '';
  const canLinkByEmail = Boolean(emailRaw) && profile.emailVerified && isValidEmail(emailRaw);

  if (canLinkByEmail) {
    const byEmail = await sql<DbUser>(
      `SELECT id, email, username, display_name, bio, is_private, created_at::text, auth_provider
       FROM users WHERE email = $1 LIMIT 1`,
      [emailRaw],
    );
    if (byEmail[0]) {
      const user = byEmail[0];
      await linkIdentity(user.id, profile);
      if (profile.displayName) {
        const next = clampText(profile.displayName, MAX_DISPLAY_NAME_LEN);
        if (next && (user.display_name === user.username || !user.display_name)) {
          await sql(`UPDATE users SET display_name = $1 WHERE id = $2`, [next, user.id]);
          user.display_name = next;
        }
      }
      return user;
    }
  }

  // New account. Prefer verified email; otherwise synthesize a stable unique placeholder.
  let email = canLinkByEmail ? emailRaw : '';
  if (!email) {
    email = `${profile.provider}.${profile.subject}@oauth.local`;
  }

  const username = await uniqueUsername(usernameSeed(profile));
  const displayName =
    clampText(profile.displayName || username, MAX_DISPLAY_NAME_LEN) || username;
  const id = newId('u');

  // Collision on synthetic/real email (rare) — fall back to subject-based email.
  try {
    await sql(
      `INSERT INTO users (id, email, username, display_name, password_hash, auth_provider)
       VALUES ($1, $2, $3, $4, NULL, $5)`,
      [id, email, username, displayName, profile.provider],
    );
  } catch {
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
