import { isBlockedEither } from '@/lib/server/accountSettings';
import { sql } from '@/lib/server/db';
import { isDayKey, kstDayKey, monthDayKeys } from '@/lib/server/kst';
import { requireUser } from '@/lib/server/session';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type DayPost = {
  id: string;
  day_key: string;
  media_id: string;
  content_type: string;
  confirmed_at: string | null;
};

export async function GET(request: Request) {
  const me = await requireUser();
  if (me instanceof Response) return me;

  const url = new URL(request.url);
  const today = kstDayKey();
  const userId = (url.searchParams.get('userId') || me.id).trim();
  const yearRaw = Number(url.searchParams.get('year') || today.slice(0, 4));
  const monthRaw = url.searchParams.get('month');
  const year = Number.isFinite(yearRaw) ? Math.min(Math.max(yearRaw, 2000), 2100) : Number(today.slice(0, 4));
  const month = monthRaw == null || monthRaw === '' ? null : Number(monthRaw);

  const owner = await sql<{ id: string; is_private: boolean }>(
    `SELECT id, is_private FROM users WHERE id = $1 LIMIT 1`,
    [userId],
  );
  if (!owner[0]) {
    return Response.json({ error: '사용자를 찾을 수 없어요.' }, { status: 404 });
  }
  if (userId !== me.id && (await isBlockedEither(me.id, userId))) {
    return Response.json({ error: '권한이 없어요.' }, { status: 403 });
  }

  const isSelf = userId === me.id;
  const isPrivate = Boolean(owner[0].is_private);
  if (!isSelf && isPrivate) {
    return Response.json(
      {
        userId,
        year,
        month,
        todayDayKey: today,
        privateHidden: true,
        days: [],
      },
      { headers: { 'cache-control': 'private, no-store' } },
    );
  }

  const params: unknown[] = [userId];
  let where = `p.author_id = $1`;
  // Month calendar shows confirmed shots only. Year grass can still mark own drafts.
  if (!isSelf || month != null) {
    where += ` AND p.confirmed_at IS NOT NULL`;
  }
  if (month != null && Number.isFinite(month) && month >= 1 && month <= 12) {
    const keys = monthDayKeys(year, month);
    params.push(keys[0], keys[keys.length - 1]);
    where += ` AND p.day_key >= $2 AND p.day_key <= $3`;
  } else {
    params.push(`${year}-01-01`, `${year}-12-31`);
    where += ` AND p.day_key >= $2 AND p.day_key <= $3`;
  }

  const rows = await sql<DayPost>(
    `SELECT p.id, p.day_key, p.media_id, m.content_type, p.confirmed_at::text AS confirmed_at
     FROM posts p
     JOIN media m ON m.id = p.media_id
     WHERE ${where}
     ORDER BY p.day_key ASC`,
    params,
  );

  const byDay = new Map(rows.map((r) => [r.day_key, r]));
  const dayKeys =
    month != null && Number.isFinite(month) && month >= 1 && month <= 12
      ? monthDayKeys(year, month)
      : rows.map((r) => r.day_key);

  const days = (month != null ? dayKeys : dayKeys.filter(isDayKey)).map((dayKey) => {
    const post = byDay.get(dayKey);
    if (!post) return { dayKey, post: null };
    return {
      dayKey,
      post: {
        id: post.id,
        dayKey: post.day_key,
        imageUri: `/api/media/${post.media_id}`,
        contentType: post.content_type,
        confirmed: Boolean(post.confirmed_at),
      },
    };
  });

  return Response.json(
    {
      userId,
      year,
      month,
      todayDayKey: today,
      privateHidden: false,
      days,
    },
    { headers: { 'cache-control': 'private, no-store' } },
  );
}
