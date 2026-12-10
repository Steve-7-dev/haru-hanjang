import { oauthProvidersStatus } from '@/lib/server/oauth/config';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Public: which OAuth buttons to show (env present). Never returns secrets. */
export async function GET() {
  return Response.json(oauthProvidersStatus(), {
    headers: { 'cache-control': 'private, no-store' },
  });
}
