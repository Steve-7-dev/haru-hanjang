import { hashPassword, verifyPassword } from '@/lib/server/crypto';
import { sql } from '@/lib/server/db';
import { clientIp, hitRateLimit } from '@/lib/server/rateLimit';
import { requireUser } from '@/lib/server/session';
import { validatePassword, validatePasswordConfirm } from '@/lib/server/validation';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const me = await requireUser();
  if (me instanceof Response) return me;
  if (me.authProvider !== 'email') {
    return Response.json(
      { error: '이메일로 가입한 계정만 비밀번호를 바꿀 수 있어요.' },
      { status: 400 },
    );
  }

  const hit = await hitRateLimit({
    bucketKey: `auth:password:user:${me.id}`,
    limit: 8,
    windowMs: 15 * 60 * 1000,
  });
  const ipHit = await hitRateLimit({
    bucketKey: `auth:password:ip:${clientIp(request)}`,
    limit: 20,
    windowMs: 15 * 60 * 1000,
  });
  if (!hit.ok || !ipHit.ok) {
    return Response.json(
      { error: '시도가 너무 많아요. 잠시 후 다시 시도해 주세요.' },
      { status: 429 },
    );
  }

  let body: { currentPassword?: string; newPassword?: string; newPasswordConfirm?: string };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: '잘못된 요청이에요.' }, { status: 400 });
  }

  const currentPassword = body.currentPassword ?? '';
  const newPassword = body.newPassword ?? '';
  const pwdErr = validatePassword(newPassword);
  if (pwdErr) return Response.json({ error: pwdErr }, { status: 400 });
  const confirmErr = validatePasswordConfirm(newPassword, body.newPasswordConfirm);
  if (confirmErr) return Response.json({ error: confirmErr }, { status: 400 });

  const rows = await sql<{ password_hash: string | null }>(
    `SELECT password_hash FROM users WHERE id = $1 LIMIT 1`,
    [me.id],
  );
  const hash = rows[0]?.password_hash;
  if (!hash || !(await verifyPassword(currentPassword, hash))) {
    return Response.json({ error: '현재 비밀번호가 올바르지 않아요.' }, { status: 400 });
  }
  if (await verifyPassword(newPassword, hash)) {
    return Response.json({ error: '지금 비밀번호와 다른 비밀번호를 써 주세요.' }, { status: 400 });
  }

  await sql(`UPDATE users SET password_hash = $1 WHERE id = $2`, [await hashPassword(newPassword), me.id]);
  return Response.json({ ok: true }, { headers: { 'cache-control': 'private, no-store' } });
}
