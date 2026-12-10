import { issueVerificationEmail, verificationRequired } from '@/lib/server/email/verification';
import { clientIp, hitRateLimit } from '@/lib/server/rateLimit';
import { requireUser } from '@/lib/server/session';
import { sql } from '@/lib/server/db';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const IP_LIMIT = 5;
const USER_LIMIT = 3;
const WINDOW_MS = 15 * 60 * 1000;

export async function POST(request: Request) {
  const me = await requireUser();
  if (me instanceof Response) return me;

  if (!verificationRequired()) {
    return Response.json(
      { ok: true, skipped: true, message: '이메일 인증이 아직 켜져 있지 않아요.' },
      { headers: { 'cache-control': 'private, no-store' } },
    );
  }

  const ip = clientIp(request);
  const ipHit = await hitRateLimit({
    bucketKey: `auth:verify-resend:ip:${ip}`,
    limit: IP_LIMIT,
    windowMs: WINDOW_MS,
  });
  const userHit = await hitRateLimit({
    bucketKey: `auth:verify-resend:user:${me.id}`,
    limit: USER_LIMIT,
    windowMs: WINDOW_MS,
  });
  if (!ipHit.ok || !userHit.ok) {
    const retry = !ipHit.ok ? ipHit.retryAfterSec : userHit.ok ? 60 : userHit.retryAfterSec;
    return Response.json(
      { error: '시도가 너무 많아요. 잠시 후 다시 시도해 주세요.' },
      { status: 429, headers: { 'retry-after': String(retry) } },
    );
  }

  const rows = await sql<{ email: string; email_verified: boolean }>(
    `SELECT email, COALESCE(email_verified, FALSE) AS email_verified FROM users WHERE id = $1 LIMIT 1`,
    [me.id],
  );
  const row = rows[0];
  if (!row) return Response.json({ error: '로그인이 필요해요.' }, { status: 401 });
  if (row.email_verified) {
    return Response.json(
      { ok: true, alreadyVerified: true },
      { headers: { 'cache-control': 'private, no-store' } },
    );
  }

  const { sent } = await issueVerificationEmail({
    request,
    userId: me.id,
    email: row.email,
  });
  if (!sent) {
    return Response.json({ error: '인증 메일을 보내지 못했어요. 잠시 후 다시 시도해 주세요.' }, { status: 502 });
  }

  return Response.json(
    { ok: true, sent: true },
    { headers: { 'cache-control': 'private, no-store' } },
  );
}
