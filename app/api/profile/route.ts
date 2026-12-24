import { loadConsistencyStats } from '@/lib/server/consistency';
import { sql } from '@/lib/server/db';
import { formatKstDateTime, formatKstDayHeader, kstDayKey } from '@/lib/server/kst';
import { publicUser, requireUser } from '@/lib/server/session';
import {
  clampText,
  MAX_BIO_LEN,
  normalizeNickname,
  validateNickname,
} from '@/lib/server/validation';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const PAGE_SIZE = 10;

export async function GET(request: Request) {
  const me = await requireUser();
  if (me instanceof Response) return me;

  const url = new URL(request.url);
  const cursor = url.searchParams.get('cursor');
  const limitRaw = Number(url.searchParams.get('limit') ?? PAGE_SIZE);
  const limit = Math.min(Math.max(1, Number.isFinite(limitRaw) ? limitRaw : PAGE_SIZE), 30);

  const dayKey = kstDayKey();
  const params: unknown[] = [me.id];
  let where = `p.author_id = $1`;
  if (cursor) {
    params.push(cursor);
    where += ` AND p.day_key < $${params.length}`;
  }
  params.push(limit + 1);

  const posts = await sql<{
    id: string;
    author_id: string;
    day_key: string;
    media_id: string;
    content_type: string;
    caption: string;
    created_at: string;
    updated_at: string;
    confirmed_at: string | null;
  }>(
    `SELECT p.id, p.author_id, p.day_key, p.media_id, m.content_type, p.caption,
            p.created_at::text, p.updated_at::text, p.confirmed_at::text AS confirmed_at
     FROM posts p
     JOIN media m ON m.id = p.media_id
     WHERE ${where}
     ORDER BY p.day_key DESC
     LIMIT $${params.length}`,
    params,
  );

  const hasMore = posts.length > limit;
  const page = hasMore ? posts.slice(0, limit) : posts;
  const nextCursor = hasMore ? page[page.length - 1]?.day_key ?? null : null;

  const countRows = await sql<{ c: string }>(
    `SELECT COUNT(*)::text AS c FROM posts WHERE author_id = $1`,
    [me.id],
  );
  const todayRows = await sql<{ c: string }>(
    `SELECT COUNT(*)::text AS c FROM posts WHERE author_id = $1 AND day_key = $2`,
    [me.id, dayKey],
  );
  const followerRows = await sql<{ c: string }>(
    `SELECT COUNT(*)::text AS c FROM follows WHERE following_id = $1`,
    [me.id],
  );
  const followingRows = await sql<{ c: string }>(
    `SELECT COUNT(*)::text AS c FROM follows WHERE follower_id = $1`,
    [me.id],
  );
  const consistency = await loadConsistencyStats(me.id, { confirmedOnly: false });

  return Response.json(
    {
      user: publicUser(me),
      todayDayKey: dayKey,
      hasTodayPost: Number(todayRows[0]?.c ?? 0) > 0,
      totalCount: Number(countRows[0]?.c ?? 0),
      streakDays: consistency.streakDays,
      yearCount: consistency.yearCount,
      followerCount: Number(followerRows[0]?.c ?? 0),
      followingCount: Number(followingRows[0]?.c ?? 0),
      nextCursor,
      posts: page.map((p) => ({
        id: p.id,
        authorId: p.author_id,
        dayKey: p.day_key,
        dayLabel: formatKstDayHeader(p.day_key),
        imageUri: `/api/media/${p.media_id}`,
        contentType: p.content_type,
        caption: p.caption,
        createdAt: p.created_at,
        updatedAt: p.updated_at,
        confirmedAt: p.confirmed_at,
        confirmed: Boolean(p.confirmed_at),
        createdAtLabel: formatKstDateTime(p.created_at),
      })),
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
