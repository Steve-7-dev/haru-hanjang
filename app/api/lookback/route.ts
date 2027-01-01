import { sql } from '@/lib/server/db';
import {
  formatKstDateTime,
  formatKstDayHeader,
  formatLookbackSubtitle,
  isDayKey,
  kstDayKey,
  kstMonthAgoDayKey,
  kstMonthStartDayKey,
  kstWeekStartDayKey,
} from '@/lib/server/kst';
import { requireUser } from '@/lib/server/session';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export type LookbackPeriod = 'week' | 'month' | 'all';

type LookbackRow = {
  id: string;
  author_id: string;
  day_key: string;
  media_id: string;
  caption: string;
  created_at: string;
  updated_at: string;
  confirmed_at: string | null;
};

function parsePeriod(raw: string | null): LookbackPeriod {
  if (raw === 'week' || raw === 'month' || raw === 'all') return raw;
  return 'month';
}

function mapSlide(p: LookbackRow) {
  return {
    id: p.id,
    authorId: p.author_id,
    dayKey: p.day_key,
    dayLabel: formatKstDayHeader(p.day_key),
    imageUri: `/api/media/${p.media_id}`,
    caption: p.caption,
    subtitle: formatLookbackSubtitle(p.day_key, p.caption),
    createdAt: p.created_at,
    updatedAt: p.updated_at,
    confirmedAt: p.confirmed_at,
    confirmed: Boolean(p.confirmed_at),
    createdAtLabel: formatKstDateTime(p.created_at),
  };
}

async function firstOwnImageDay(userId: string): Promise<string | null> {
  const rows = await sql<{ day_key: string }>(
    `SELECT p.day_key
     FROM posts p
     JOIN media m ON m.id = p.media_id
     WHERE p.author_id = $1
       AND m.content_type LIKE 'image/%'
     ORDER BY p.day_key ASC
     LIMIT 1`,
    [userId],
  );
  return rows[0]?.day_key ?? null;
}

async function loadOwnImages(userId: string, fromDay: string | null, toDay: string) {
  const params: unknown[] = [userId];
  let where = `p.author_id = $1`;
  if (fromDay) {
    params.push(fromDay);
    where += ` AND p.day_key >= $${params.length}`;
  }
  params.push(toDay);
  where += ` AND p.day_key <= $${params.length}`;
  where += ` AND m.content_type LIKE 'image/%'`;

  return sql<LookbackRow>(
    `SELECT p.id, p.author_id, p.day_key, p.media_id, p.caption,
            p.created_at::text, p.updated_at::text, p.confirmed_at::text AS confirmed_at
     FROM posts p
     JOIN media m ON m.id = p.media_id
     WHERE ${where}
     ORDER BY p.day_key ASC`,
    params,
  );
}

export async function GET(request: Request) {
  const me = await requireUser();
  if (me instanceof Response) return me;

  const url = new URL(request.url);
  const mode = url.searchParams.get('mode');
  const today = kstDayKey();

  if (mode === 'bounds') {
    const firstDayKey = await firstOwnImageDay(me.id);
    return Response.json(
      { todayDayKey: today, firstDayKey },
      { headers: { 'cache-control': 'private, no-store' } },
    );
  }

  const fromParam = url.searchParams.get('from');
  const toParam = url.searchParams.get('to');
  if (fromParam || toParam) {
    if (!fromParam || !toParam || !isDayKey(fromParam) || !isDayKey(toParam)) {
      return Response.json({ error: '시작일과 종료일을 확인해 주세요.' }, { status: 400 });
    }
    if (fromParam > toParam) {
      return Response.json({ error: '시작일이 종료일보다 늦을 수 없어요.' }, { status: 400 });
    }
    if (toParam > today || fromParam > today) {
      // KST day keys compare as YYYY-MM-DD. Today is inclusive.
      return Response.json({ error: '종료일은 오늘 이후로 둘 수 없어요.' }, { status: 400 });
    }
    const rows = await loadOwnImages(me.id, fromParam, toParam);
    return Response.json(
      {
        fromDay: fromParam,
        toDay: toParam,
        count: rows.length,
        posts: rows.map(mapSlide),
      },
      { headers: { 'cache-control': 'private, no-store' } },
    );
  }

  const periodParam = url.searchParams.get('period');
  if (periodParam) {
    const period = parsePeriod(periodParam);
    const fromDay =
      period === 'week' ? kstWeekStartDayKey() : period === 'month' ? kstMonthStartDayKey() : null;
    const rows = await loadOwnImages(me.id, fromDay, today);
    return Response.json(
      {
        period,
        fromDay,
        toDay: today,
        count: rows.length,
        posts: rows.map(mapSlide),
      },
      { headers: { 'cache-control': 'private, no-store' } },
    );
  }

  const fromDay = kstMonthAgoDayKey(today);
  const rows = await loadOwnImages(me.id, fromDay, today);
  return Response.json(
    {
      fromDay,
      toDay: today,
      count: rows.length,
      posts: rows.map(mapSlide),
    },
    { headers: { 'cache-control': 'private, no-store' } },
  );
}
