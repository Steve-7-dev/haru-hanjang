import { sql } from '@/lib/server/db';
import {
  formatKstDateTime,
  formatKstDayHeader,
  formatLookbackSubtitle,
  kstDayKey,
  kstMonthStartDayKey,
  kstWeekStartDayKey,
  monthDayKeys,
  shiftDayKey,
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

function yearAgoDayKey(today: string): string {
  const [y, m, d] = today.split('-').map(Number);
  const year = (y || 2026) - 1;
  const last = new Date(Date.UTC(year, m || 1, 0, 12)).getUTCDate();
  const day = Math.min(d || 1, last);
  return `${year}-${String(m).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function monthAgoDayKey(today: string): string {
  const [y, m, d] = today.split('-').map(Number);
  let year = y || 2026;
  let month = (m || 1) - 1;
  if (month < 1) {
    month = 12;
    year -= 1;
  }
  const last = new Date(Date.UTC(year, month, 0, 12)).getUTCDate();
  const day = Math.min(d || 1, last);
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

async function findOnThisDay(userId: string, today: string) {
  const yearAgo = yearAgoDayKey(today);
  const monthAgo = monthAgoDayKey(today);
  const weekAgo = shiftDayKey(today, -7);
  const preferred = [
    { dayKey: yearAgo, label: '1년 전 오늘' },
    { dayKey: monthAgo, label: '한 달 전 오늘' },
    { dayKey: weekAgo, label: '일주일 전 오늘' },
  ];

  const exact = await sql<LookbackRow>(
    `SELECT p.id, p.author_id, p.day_key, p.media_id, p.caption,
            p.created_at::text, p.updated_at::text, p.confirmed_at::text AS confirmed_at
     FROM posts p
     JOIN media m ON m.id = p.media_id
     WHERE p.author_id = $1
       AND p.day_key IN ($2, $3, $4)
       AND m.content_type LIKE 'image/%'`,
    [userId, yearAgo, monthAgo, weekAgo],
  );
  const byDay = new Map(exact.map((row) => [row.day_key, row]));
  for (const candidate of preferred) {
    const row = byDay.get(candidate.dayKey);
    if (row) {
      return { match: 'exact' as const, label: candidate.label, post: mapSlide(row) };
    }
  }

  const nearest = await sql<LookbackRow>(
    `SELECT p.id, p.author_id, p.day_key, p.media_id, p.caption,
            p.created_at::text, p.updated_at::text, p.confirmed_at::text AS confirmed_at
     FROM posts p
     JOIN media m ON m.id = p.media_id
     WHERE p.author_id = $1
       AND p.day_key < $2
       AND m.content_type LIKE 'image/%'
     ORDER BY ABS(p.day_key::date - $3::date) ASC, p.day_key DESC
     LIMIT 1`,
    [userId, today, yearAgo],
  );
  if (!nearest[0]) {
    return { match: 'none' as const, label: '1년 전 오늘', post: null };
  }
  return {
    match: 'nearest' as const,
    label: '가장 가까운 그날',
    post: mapSlide(nearest[0]),
  };
}

export async function GET(request: Request) {
  const me = await requireUser();
  if (me instanceof Response) return me;

  const url = new URL(request.url);
  const mode = url.searchParams.get('mode');
  const today = kstDayKey();

  if (mode === 'onthisday') {
    const found = await findOnThisDay(me.id, today);
    return Response.json(
      { todayDayKey: today, ...found },
      { headers: { 'cache-control': 'private, no-store' } },
    );
  }

  if (mode === 'recap') {
    const monthParam = url.searchParams.get('month');
    let year = Number(today.slice(0, 4));
    let month = Number(today.slice(5, 7));
    if (monthParam && /^\d{4}-\d{2}$/.test(monthParam)) {
      year = Number(monthParam.slice(0, 4));
      month = Number(monthParam.slice(5, 7));
    }
    const keys = monthDayKeys(year, month);
    const fromDay = keys[0];
    const toDay = keys[keys.length - 1] > today ? today : keys[keys.length - 1];
    const rows = fromDay <= toDay ? await loadOwnImages(me.id, fromDay, toDay) : [];
    return Response.json(
      {
        mode: 'recap',
        month: `${year}-${String(month).padStart(2, '0')}`,
        fromDay,
        toDay,
        count: rows.length,
        posts: rows.map(mapSlide),
      },
      { headers: { 'cache-control': 'private, no-store' } },
    );
  }

  const period = parsePeriod(url.searchParams.get('period'));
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
