import { loadConsistencyStats } from '@/lib/server/consistency';
import { sql } from '@/lib/server/db';
import { kstDayKey } from '@/lib/server/kst';
import { publicUser, requireUser } from '@/lib/server/session';
import {
  clampText,
  MAX_BIO_LEN,
  normalizeNickname,
  validateNickname,
} from '@/lib/server/validation';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const me = await requireUser();
  if (me instanceof Response) return me;

  const dayKey = kstDayKey();
  const [todayRows, followerRows, followingRows, consistency] = await Promise.all([
    sql<{ c: string }>(
      `SELECT COUNT(*)::text AS c FROM posts WHERE author_id = $1 AND day_key = $2`,
      [me.id, dayKey],
    ),
    sql<{ c: string }>(`SELECT COUNT(*)::text AS c FROM follows WHERE following_id = $1`, [me.id]),
    sql<{ c: string }>(`SELECT COUNT(*)::text AS c FROM follows WHERE follower_id = $1`, [me.id]),
    loadConsistencyStats(me.id, { confirmedOnly: false }),
  ]);

  return Response.json(
    {
      user: publicUser(me),
      todayDayKey: dayKey,
      hasTodayPost: Number(todayRows[0]?.c ?? 0) > 0,
      totalCount: consistency.totalCount,
      streakDays: consistency.streakDays,
      yearCount: consistency.yearCount,
      followerCount: Number(followerRows[0]?.c ?? 0),
      followingCount: Number(followingRows[0]?.c ?? 0),
    },
    { headers: { 'cache-control': 'private, no-store' } },
  );
}

export async function PATCH(request: Request) {
  const me = await requireUser();
  if (me instanceof Response) return me;

  let body: {
    nickname?: string;
    displayName?: string;
    bio?: string;
    username?: string;
    isPrivate?: boolean;
  };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: '잘못된 요청이에요.' }, { status: 400 });
  }

  let nickname = me.displayName || me.username;
  let bio = me.bio;
  let isPrivate = me.isPrivate;

  const nickRaw = body.nickname ?? body.username ?? body.displayName;
  if (nickRaw != null) {
    const nErr = validateNickname(nickRaw);
    if (nErr) return Response.json({ error: nErr }, { status: 400 });
    nickname = normalizeNickname(nickRaw);
    const clash = await sql(
      `SELECT 1 FROM users WHERE username = $1 AND id <> $2 LIMIT 1`,
      [nickname, me.id],
    );
    if (clash.length) {
      return Response.json({ error: '이미 쓰는 닉네임이에요.' }, { status: 409 });
    }
  }
  if (body.bio != null) {
    bio = clampText(body.bio, MAX_BIO_LEN);
  }
  if (typeof body.isPrivate === 'boolean') {
    isPrivate = body.isPrivate;
  }

  await sql(
    `UPDATE users SET display_name = $1, bio = $2, username = $3, is_private = $4 WHERE id = $5`,
    [nickname, bio, nickname, isPrivate, me.id],
  );

  return Response.json(
    {
      user: publicUser({
        ...me,
        displayName: nickname,
        bio,
        username: nickname,
        isPrivate,
      }),
    },
    { headers: { 'cache-control': 'private, no-store' } },
  );
}
