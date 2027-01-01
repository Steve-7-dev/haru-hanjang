const KST = 'Asia/Seoul';

export function clientKstDayKey(date: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: KST,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? '';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

/** True only when the KST day key is after today. Today itself is allowed. */
export function isAfterKstToday(dayKey: string, today: string = clientKstDayKey()): boolean {
  return isDayKey(dayKey) && isDayKey(today) && dayKey > today;
}

export function clientKstYearMonth(date: Date = new Date()): { year: number; month: number } {
  const key = clientKstDayKey(date);
  const [year, month] = key.split('-').map(Number);
  return { year, month };
}

export function isDayKey(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

/** Same calendar day one month earlier, clamped to that month's last day. */
export function clientMonthAgoDayKey(today: string = clientKstDayKey()): string {
  const [y, m, d] = today.split('-').map(Number);
  let year = y || 2026;
  let month = (m || 1) - 1;
  if (month < 1) {
    month = 12;
    year -= 1;
  }
  const last = daysInMonth(year, month);
  const day = Math.min(d || 1, last);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${year}-${pad(month)}-${pad(day)}`;
}

export function defaultLookbackRange(today: string = clientKstDayKey()): { start: string; end: string } {
  return { start: clientMonthAgoDayKey(today), end: today };
}

export function shiftDayKey(dayKey: string, deltaDays: number): string {
  const [y, m, d] = dayKey.split('-').map(Number);
  const utc = new Date(Date.UTC(y, (m || 1) - 1, (d || 1) + deltaDays, 12, 0, 0));
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${utc.getUTCFullYear()}-${pad(utc.getUTCMonth() + 1)}-${pad(utc.getUTCDate())}`;
}

export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0, 12, 0, 0)).getUTCDate();
}

export function sundayIndex(dayKey: string): number {
  const [y, m, d] = dayKey.split('-').map(Number);
  return new Date(Date.UTC(y, (m || 1) - 1, d || 1, 12, 0, 0)).getUTCDay();
}

export function monthLabel(year: number, month: number): string {
  return `${year}년 ${month}월`;
}

export const WEEKDAYS_KO = ['일', '월', '화', '수', '목', '금', '토'] as const;
