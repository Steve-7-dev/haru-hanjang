export type OAuthProvider = 'google' | 'apple';

function trim(value: string | undefined): string {
  return (value ?? '').trim();
}

export function googleConfigured(): boolean {
  return Boolean(trim(process.env.GOOGLE_CLIENT_ID) && trim(process.env.GOOGLE_CLIENT_SECRET));
}

export function appleConfigured(): boolean {
  return Boolean(
    trim(process.env.APPLE_CLIENT_ID) &&
      trim(process.env.APPLE_TEAM_ID) &&
      trim(process.env.APPLE_KEY_ID) &&
      trim(process.env.APPLE_PRIVATE_KEY),
  );
}

export function oauthProvidersStatus() {
  return {
    google: googleConfigured(),
    apple: appleConfigured(),
  };
}

export function googleEnv() {
  const clientId = trim(process.env.GOOGLE_CLIENT_ID);
  const clientSecret = trim(process.env.GOOGLE_CLIENT_SECRET);
  if (!clientId || !clientSecret) return null;
  return { clientId, clientSecret };
}

export function appleEnv() {
  const clientId = trim(process.env.APPLE_CLIENT_ID);
  const teamId = trim(process.env.APPLE_TEAM_ID);
  const keyId = trim(process.env.APPLE_KEY_ID);
  const privateKey = trim(process.env.APPLE_PRIVATE_KEY).replace(/\\n/g, '\n');
  if (!clientId || !teamId || !keyId || !privateKey) return null;
  return { clientId, teamId, keyId, privateKey };
}

/** Prefer APP_BASE_URL; otherwise derive from the incoming request. */
export function appBaseUrl(request: Request): string {
  const fromEnv = trim(process.env.APP_BASE_URL).replace(/\/$/, '');
  if (fromEnv) return fromEnv;
  const host = request.headers.get('x-forwarded-host') || request.headers.get('host');
  const proto = request.headers.get('x-forwarded-proto') || 'http';
  if (host) return `${proto.split(',')[0]!.trim()}://${host.split(',')[0]!.trim()}`;
  return 'http://localhost:3000';
}

export function oauthRedirectUri(request: Request, provider: OAuthProvider): string {
  return `${appBaseUrl(request)}/api/auth/oauth/${provider}/callback`;
}

export const OAUTH_STATE_COOKIE = 'odos_oauth_state';
export const OAUTH_NONCE_COOKIE = 'odos_oauth_nonce';
export const OAUTH_PROVIDER_COOKIE = 'odos_oauth_provider';

export function oauthCookieOptions(maxAgeSec = 600) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax' as const,
    path: '/',
    maxAge: maxAgeSec,
  };
}
