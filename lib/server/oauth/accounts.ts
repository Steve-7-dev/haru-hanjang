import { newId } from '@/lib/server/crypto';
import { sql } from '@/lib/server/db';
import {
  isValidEmail,
  MAX_NICKNAME_LEN,
  normalizeEmail,
  normalizeNickname,
} from '@/lib/server/validation';

import type { OAuthProvider } from './config';

export type OAuthProfile = {
  provider: OAuthProvider;
  subject: string;
  email?: string;
  emailVerified: boolean;
  /** Ignored for nicknames — OAuth never sets a separate "name". */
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
  email_verified: boolean;
};

function isApplePrivateRelay(email: string): boolean {
  return email.endsWith('@privaterelay.appleid.com');
}

async function uniqueNickname(seed: string): Promise<string> {
  let base = normalizeNickname(seed).replace(/[^0-9a-z._가-힣]/gi, '');
  if (base.length < 2) base = `user${base}`;
  if (base.length > 16) base = base.slice(0, 16);
  for (let i = 0; i < 12; i++) {
    const candidate = i === 0 ? base : `${base}${Math.floor(Math.random() * 9000 + 1000)}`;
    const taken = await sql(`SELECT 1 FROM users WHERE username = $1 LIMIT 1`, [candidate]);
    if (!taken.length) return candidate.slice(0, MAX_NICKNAME_LEN);
  }
  return `user${newId('u').slice(-10)}`;
}

/** Nickname seed only — never use provider "name". */
function nicknameSeed(profile: OAuthProfile): string {
  if (profile.email && !isApplePrivateRelay(profile.email)) {
    const local = profile.email.split('@')[0] || 'user';
    return local;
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
 * Nickname only — provider given names are never applied.
 */
export async function resolveOAuthUser(profile: OAuthProfile): Promise<DbUser> {
  const bySubject = await sql<DbUser>(
    `SELECT u.id, u.email, u.username, u.display_name, u.bio, u.is_private,
            u.created_at::text, u.auth_provider, u.email_verified
     FROM oauth_identities oi
     JOIN users u ON u.id = oi.user_id
     WHERE oi.provider = $1 AND oi.subject = $2
     LIMIT 1`,
    [profile.provider, profile.subject],
  );
  if (bySubject[0]) {
    const user = bySubject[0];
    if (profile.emailVerified && profile.email && !user.email_verified) {
      await sql(`UPDATE users SET email_verified = TRUE WHERE id = $1`, [user.id]);
      user.email_verified = true;
    }
    await linkIdentity(user.id, profile);
    return user;
  }

  const emailRaw = profile.email ? normalizeEmail(profile.email) : '';
  const canUseVerifiedEmail = Boolean(emailRaw) && profile.emailVerified && isValidEmail(emailRaw);

  if (canUseVerifiedEmail) {
    const byEmail = await sql<DbUser>(
      `SELECT id, email, username, display_name, bio, is_private, created_at::text,
              auth_provider, email_verified
       FROM users WHERE email = $1 LIMIT 1`,
      [emailRaw],
    );
    if (byEmail[0]) {
      const user = byEmail[0];
      if (user.email_verified) {
        await linkIdentity(user.id, profile);
        return user;
      }

      const placeholder = `unverified.${user.id.replace(/[^a-zA-Z0-9]/g, '').slice(-18)}@oauth.local`;
      await sql(`UPDATE users SET email = $1 WHERE id = $2 AND email = $3`, [
        placeholder,
        user.id,
        emailRaw,
      ]);
      await sql(`DELETE FROM sessions WHERE user_id = $1`, [user.id]);
    }
  }

  let email = canUseVerifiedEmail ? emailRaw : '';
  if (!email) {
    email = `${profile.provider}.${profile.subject}@oauth.local`;
  }

  const nickname = await uniqueNickname(nicknameSeed(profile));
  const id = newId('u');
  const emailVerified = canUseVerifiedEmail;

  try {
    await sql(
      `INSERT INTO users (id, email, username, display_name, password_hash, auth_provider, email_verified)
       VALUES ($1, $2, $3, $4, NULL, $5, $6)`,
      [id, email, nickname, nickname, profile.provider, emailVerified],
    );
  } catch {
    email = `${profile.provider}.${profile.subject}@oauth.local`;
    const fallback = await uniqueNickname(`${profile.provider}${profile.subject.slice(0, 8)}`);
    await sql(
      `INSERT INTO users (id, email, username, display_name, password_hash, auth_provider, email_verified)
       VALUES ($1, $2, $3, $4, NULL, $5, FALSE)`,
      [id, email, fallback, fallback, profile.provider],
    );
    await linkIdentity(id, profile);
    return {
      id,
      email,
      username: fallback,
      display_name: fallback,
      bio: '',
      is_private: false,
      created_at: new Date().toISOString(),
      auth_provider: profile.provider,
      email_verified: false,
    };
  }

  await linkIdentity(id, profile);

  return {
    id,
    email,
    username: nickname,
    display_name: nickname,
    bio: '',
    is_private: false,
    created_at: new Date().toISOString(),
    auth_provider: profile.provider,
    email_verified: emailVerified,
  };
}

export function toSessionShape(user: DbUser) {
  return {
    id: user.id,
    email: user.email,
    username: user.username,
    displayName: user.display_name || user.username,
    bio: user.bio,
    isPrivate: user.is_private,
    createdAt: user.created_at,
    authProvider: (user.auth_provider === 'google' || user.auth_provider === 'apple'
      ? user.auth_provider
      : 'email') as 'email' | 'google' | 'apple',
  };
}
