import { SignJWT, importPKCS8 } from 'jose';

import { appleEnv } from './config';

/** Apple client_secret is a short-lived ES256 JWT signed with the .p8 key. */
export async function createAppleClientSecret(): Promise<string | null> {
  const env = appleEnv();
  if (!env) return null;
  const key = await importPKCS8(env.privateKey, 'ES256');
  const now = Math.floor(Date.now() / 1000);
  return new SignJWT({})
    .setProtectedHeader({ alg: 'ES256', kid: env.keyId })
    .setIssuer(env.teamId)
    .setIssuedAt(now)
    .setExpirationTime(now + 60 * 60 * 24 * 150) // ≤ 6 months
    .setAudience('https://appleid.apple.com')
    .setSubject(env.clientId)
    .sign(key);
}
