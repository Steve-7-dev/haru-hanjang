import { cookies } from 'next/headers';

import { deleteUserAccount } from '@/lib/server/accountSettings';
import { verifyPassword } from '@/lib/server/crypto';
import { sql } from '@/lib/server/db';
import { clientIp, hitRateLimit } from '@/lib/server/rateLimit';
import { requireUser, SESSION_COOKIE } from '@/lib/server/session';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function DELETE(request: Request) {
  const me = await requireUser();
  if (me instanceof Response) return me;

  const hit = await hitRateLimit({
    bucketKey: `auth:delete:user:${me.id}`,
    limit: 5,
    windowMs: 15 * 60 * 1000,
  });
  const ipHit = await hitRateLimit({
    bucketKey: `auth:delete:ip:${clientIp(request)}`,
    limit: 10,
    windowMs: 15 * 60 * 1000,
  });
  if (!hit.ok || !ipHit.ok) {
    return Response.json(
      { error: '시도가 너무 많아요. 잠시 후 다시 시도해 주세요.' },
      { status: 429 },
    );
  }

  let body: { password?: string; confirm?: string };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: '잘못된 요청이에요.' }, { status: 400 });
  }
  if ((body.confirm ?? '').trim() !== '탈퇴') {
    return Response.json({ error: '확인 문구에 탈퇴를 입력해 주세요.' }, { status: 400 });
  }

  if (me.authProvider === 'email') {
    const rows = await sql<{ password_hash: string | null }>(
      `SELECT password_hash FROM users WHERE id = $1 LIMIT 1`,
      [me.id],
    );
    const hash = rows[0]?.password_hash;
    if (!hash || !(await verifyPassword(body.password ?? '', hash))) {
      return Response.json({ error: '비밀번호가 올바르지 않아요.' }, { status: 400 });
    }
  }

  await deleteUserAccount(me.id);

  const jar = await cookies();
  jar.set(SESSION_COOKIE, '', {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  });
  return Response.json({ ok: true }, { headers: { 'cache-control': 'private, no-store' } });
}
