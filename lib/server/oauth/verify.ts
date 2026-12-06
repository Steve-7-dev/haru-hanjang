import { createHash } from 'node:crypto';

import { createRemoteJWKSet, jwtVerify, type JWTPayload } from 'jose';

const googleJwks = createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'));
const appleJwks = createRemoteJWKSet(new URL('https://appleid.apple.com/auth/keys'));

export type VerifiedIdToken = {
  sub: string;
  email?: string;
  emailVerified: boolean;
  name?: string;
  nonce?: string;
  payload: JWTPayload;
};

function sha256Hex(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

export async function verifyGoogleIdToken(opts: {
  idToken: string;
  clientId: string;
  nonce: string;
}): Promise<VerifiedIdToken> {
  const { payload } = await jwtVerify(opts.idToken, googleJwks, {
    issuer: ['https://accounts.google.com', 'accounts.google.com'],
    audience: opts.clientId,
  });
  const sub = typeof payload.sub === 'string' ? payload.sub : '';
  if (!sub) throw new Error('missing_sub');
  const tokenNonce = typeof payload.nonce === 'string' ? payload.nonce : '';
  // Google echoes the raw nonce.
  if (!tokenNonce || tokenNonce !== opts.nonce) throw new Error('nonce_mismatch');
  const email = typeof payload.email === 'string' ? payload.email : undefined;
  const emailVerified = payload.email_verified === true || payload.email_verified === 'true';
  const name = typeof payload.name === 'string' ? payload.name : undefined;
  return { sub, email, emailVerified, name, nonce: tokenNonce, payload };
}

export async function verifyAppleIdToken(opts: {
  idToken: string;
  clientId: string;
  nonce: string;
}): Promise<VerifiedIdToken> {
  const { payload } = await jwtVerify(opts.idToken, appleJwks, {
    issuer: 'https://appleid.apple.com',
    audience: opts.clientId,
  });
  const sub = typeof payload.sub === 'string' ? payload.sub : '';
  if (!sub) throw new Error('missing_sub');
  const tokenNonce = typeof payload.nonce === 'string' ? payload.nonce : '';
  // Apple stores SHA-256(hex) of the authorization nonce in the id_token.
  const expected = sha256Hex(opts.nonce);
  if (!tokenNonce || tokenNonce !== expected) throw new Error('nonce_mismatch');
  const email = typeof payload.email === 'string' ? payload.email : undefined;
  // Apple may omit email_verified or send "true" as a string.
  const emailVerified =
    payload.email_verified === true ||
    payload.email_verified === 'true' ||
    (Boolean(email) && payload.email_verified !== false && payload.email_verified !== 'false');
  return { sub, email, emailVerified, nonce: tokenNonce, payload };
}
