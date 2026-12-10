import { appBaseUrl } from '@/lib/server/oauth/config';
import { consumeVerificationToken } from '@/lib/server/email/verification';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const url = new URL(request.url);
  const token = url.searchParams.get('token') ?? '';
  const base = appBaseUrl(request);

  if (!token) {
    return Response.redirect(`${base}/login?oauth_error=verify_failed`, 303);
  }

  const result = await consumeVerificationToken(token);
  if (!result.ok) {
    return Response.redirect(`${base}/login?oauth_error=verify_failed`, 303);
  }

  return Response.redirect(`${base}/feed?verified=1`, 303);
}
