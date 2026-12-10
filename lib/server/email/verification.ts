import { hashToken, newId, newSessionToken } from '@/lib/server/crypto';
import { sql } from '@/lib/server/db';
import { appBaseUrl } from '@/lib/server/oauth/config';

import { resendConfigured, sendResendEmail, warnIfResendMissing } from './resend';

const TOKEN_TTL_MS = 24 * 60 * 60 * 1000;

export function verificationRequired(): boolean {
  return resendConfigured();
}

export async function issueVerificationEmail(opts: {
  request: Request;
  userId: string;
  email: string;
}): Promise<{ sent: boolean }> {
  if (!resendConfigured()) {
    warnIfResendMissing();
    return { sent: false };
  }

  const raw = newSessionToken();
  const tokenHash = hashToken(raw);
  const id = newId('ev');
  const expires = new Date(Date.now() + TOKEN_TTL_MS).toISOString();

  await sql(`DELETE FROM email_verifications WHERE user_id = $1`, [opts.userId]);
  await sql(
    `INSERT INTO email_verifications (id, user_id, token_hash, expires_at)
     VALUES ($1, $2, $3, $4)`,
    [id, opts.userId, tokenHash, expires],
  );

  const link = `${appBaseUrl(opts.request)}/api/auth/verify-email?token=${encodeURIComponent(raw)}`;
  const result = await sendResendEmail({
    to: opts.email,
    subject: '하루한장 이메일 인증',
    text: `하루한장 가입을 완료하려면 다음 링크를 열어 주세요.\n\n${link}\n\n링크는 24시간 동안 유효해요.`,
    html: `<p>하루한장 가입을 완료하려면 아래 버튼을 눌러 이메일을 인증해 주세요.</p>
<p><a href="${link}">이메일 인증하기</a></p>
<p style="color:#666;font-size:13px">링크는 24시간 동안 유효해요. 본인이 요청하지 않았다면 이 메일을 무시해 주세요.</p>`,
  });

  return { sent: result.ok };
}

export async function consumeVerificationToken(
  rawToken: string,
): Promise<{ ok: true; userId: string } | { ok: false }> {
  const tokenHash = hashToken(rawToken);
  const rows = await sql<{ user_id: string }>(
    `SELECT user_id FROM email_verifications
     WHERE token_hash = $1 AND expires_at > NOW()
     LIMIT 1`,
    [tokenHash],
  );
  const row = rows[0];
  if (!row) return { ok: false };

  await sql(`UPDATE users SET email_verified = TRUE WHERE id = $1`, [row.user_id]);
  await sql(`DELETE FROM email_verifications WHERE user_id = $1`, [row.user_id]);
  return { ok: true, userId: row.user_id };
}

/**
 * When Resend is configured, unverified users cannot take the gated action.
 * When Resend is off, always allows (existing publish behavior).
 */
async function assertEmailVerified(
  userId: string,
  unverifiedMessage: string,
): Promise<Response | null> {
  if (!verificationRequired()) return null;
  const rows = await sql<{ email_verified: boolean }>(
    `SELECT COALESCE(email_verified, FALSE) AS email_verified
     FROM users WHERE id = $1 LIMIT 1`,
    [userId],
  );
  const row = rows[0];
  if (!row) {
    return Response.json({ error: '로그인이 필요해요.' }, { status: 401 });
  }
  if (row.email_verified) return null;
  return Response.json(
    {
      error: unverifiedMessage,
      code: 'email_unverified',
    },
    { status: 403 },
  );
}

/** When Resend is configured, unverified users cannot post. */
export async function assertCanPost(userId: string): Promise<Response | null> {
  return assertEmailVerified(
    userId,
    '이메일 인증 후에 사진을 올릴 수 있어요. 받은편지함을 확인해 주세요.',
  );
}

/** When Resend is configured, unverified users cannot like or comment. */
export async function assertCanEngage(userId: string): Promise<Response | null> {
  return assertEmailVerified(
    userId,
    '이메일 인증 후에 좋아요와 댓글을 사용할 수 있어요. 받은편지함을 확인해 주세요.',
  );
}
