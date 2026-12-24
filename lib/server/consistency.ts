import { sql } from './db';
import { kstDayKey, kstYear, shiftDayKey } from './kst';

export type ConsistencyStats = {
  streakDays: number;
  yearCount: number;
  totalCount: number;
};

/** Consecutive posted days ending today, or yesterday if today is still empty. */
export function computeStreak(dayKeys: Iterable<string>, today: string): number {
  const set = new Set(dayKeys);
  let cursor = set.has(today) ? today : shiftDayKey(today, -1);
  let streak = 0;
  while (set.has(cursor)) {
    streak += 1;
    cursor = shiftDayKey(cursor, -1);
  }
  return streak;
}

export async function loadAuthorDayKeys(
  authorId: string,
  opts: { confirmedOnly: boolean },
): Promise<string[]> {
  const rows = await sql<{ day_key: string }>(
    opts.confirmedOnly
      ? `SELECT day_key FROM posts WHERE author_id = $1 AND confirmed_at IS NOT NULL ORDER BY day_key ASC`
      : `SELECT day_key FROM posts WHERE author_id = $1 ORDER BY day_key ASC`,
    [authorId],
  );
  return rows.map((r) => r.day_key);
}

export async function loadConsistencyStats(
  authorId: string,
  opts: { confirmedOnly: boolean },
): Promise<ConsistencyStats> {
  const today = kstDayKey();
  const year = String(kstYear());
  const dayKeys = await loadAuthorDayKeys(authorId, opts);
  return {
    streakDays: computeStreak(dayKeys, today),
    yearCount: dayKeys.filter((key) => key.startsWith(`${year}-`)).length,
    totalCount: dayKeys.length,
  };
}
