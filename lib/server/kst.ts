const KST = 'Asia/Seoul';

/** Hour 0–23 in Asia/Seoul. */
export function kstHour(date: Date = new Date()): number {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: KST,
    hour: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const raw = parts.find((p) => p.type === 'hour')?.value ?? '0';
  const hour = Number(raw);
  if (!Number.isFinite(hour)) return 0;
  return hour === 24 ? 0 : hour;
}

export function kstDayKey(date: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: KST,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

/** Display form: 2026.11.23 07:45 (KST) */
export function formatKstDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: KST,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(d);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  return `${get('year')}.${get('month')}.${get('day')} ${get('hour')}:${get('minute')}`;
}

export function formatKstDayHeader(dayKey: string): string {
  const [y, m, d] = dayKey.split('-');
  if (!y || !m || !d) return dayKey;
  return `${y}.${m}.${d}`;
}

/** "11월 24일" from day_key YYYY-MM-DD */
export function formatKstMonthDay(dayKey: string): string {
  const [, m, d] = dayKey.split('-');
  if (!m || !d) return dayKey;
  return `${Number(m)}월 ${Number(d)}일`;
}

/** Caption subtitle for lookback: date only, or "11월 24일, caption". */
export function formatLookbackSubtitle(dayKey: string, caption: string): string {
  const datePart = formatKstMonthDay(dayKey);
  let line = caption.trim();
  if (!line) return datePart;
  const escaped = datePart.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const prefix = new RegExp(`^${escaped}\\s*[,，]?\\s*`);
  for (let i = 0; i < 4 && prefix.test(line); i += 1) {
    line = line.replace(prefix, '').trim();
  }
  return line ? `${datePart}, ${line}` : datePart;
}

function kstYmdParts(date: Date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: KST,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'short',
  }).formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  return {
    year: Number(get('year')),
    month: Number(get('month')),
    day: Number(get('day')),
    weekday: get('weekday'),
  };
}

function pad2(n: number) {
  return String(n).padStart(2, '0');
}

export function isDayKey(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

/** Shift a KST calendar day key by whole days (can be negative). */
export function shiftDayKey(dayKey: string, deltaDays: number): string {
  const [y, m, d] = dayKey.split('-').map(Number);
  const utc = new Date(Date.UTC(y, (m || 1) - 1, (d || 1) + deltaDays, 12, 0, 0));
  return `${utc.getUTCFullYear()}-${pad2(utc.getUTCMonth() + 1)}-${pad2(utc.getUTCDate())}`;
}

export function kstYear(date: Date = new Date()): number {
  return kstYmdParts(date).year;
}

export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0, 12, 0, 0)).getUTCDate();
}

export function monthDayKeys(year: number, month: number): string[] {
  const last = daysInMonth(year, month);
  return Array.from({ length: last }, (_, i) => `${year}-${pad2(month)}-${pad2(i + 1)}`);
}

/** Sunday = 0 … Saturday = 6 for a KST calendar day key. */
export function sundayIndex(dayKey: string): number {
  const [y, m, d] = dayKey.split('-').map(Number);
  return new Date(Date.UTC(y, (m || 1) - 1, d || 1, 12, 0, 0)).getUTCDay();
}

export function clampMonth(year: number, month: number): { year: number; month: number } {
  let y = year;
  let m = month;
  while (m < 1) {
    m += 12;
    y -= 1;
  }
  while (m > 12) {
    m -= 12;
    y += 1;
  }
  return { year: y, month: m };
}

/** Monday-start week in KST (YYYY-MM-DD). */
export function kstWeekStartDayKey(date: Date = new Date()): string {
  const { year, month, day, weekday } = kstYmdParts(date);
  const weekdayIndex: Record<string, number> = {
    Mon: 0,
    Tue: 1,
    Wed: 2,
    Thu: 3,
    Fri: 4,
    Sat: 5,
    Sun: 6,
  };
  const offset = weekdayIndex[weekday] ?? 0;
  // Build a UTC noon date for the KST calendar day, then subtract offset days.
  const utc = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
  utc.setUTCDate(utc.getUTCDate() - offset);
  return `${utc.getUTCFullYear()}-${pad2(utc.getUTCMonth() + 1)}-${pad2(utc.getUTCDate())}`;
}

export function kstMonthStartDayKey(date: Date = new Date()): string {
  const { year, month } = kstYmdParts(date);
  return `${year}-${pad2(month)}-01`;
}

/** Same calendar day one month earlier, clamped to that month's last day. */
export function kstMonthAgoDayKey(today: string = kstDayKey()): string {
  const [y, m, d] = today.split('-').map(Number);
  let year = y || 2026;
  let month = (m || 1) - 1;
  if (month < 1) {
    month = 12;
    year -= 1;
  }
  const last = new Date(Date.UTC(year, month, 0, 12)).getUTCDate();
  const day = Math.min(d || 1, last);
  return `${year}-${pad2(month)}-${pad2(day)}`;
}
