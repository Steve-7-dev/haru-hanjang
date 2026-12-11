/**
 * Caption ideas for today's one photo.
 *
 * Local rules (date, weekday, season, photo metadata) only — photo metadata
 * and captions are never sent to an external model.
 */

export type PhotoMeta = {
  fileName?: string;
  mimeType?: string;
  width?: number;
  height?: number;
  byteSize?: number;
  /** ISO-8601, or an EXIF clock time already normalized to YYYY-MM-DDTHH:mm:ss. */
  takenAt?: string;
};

export type CaptionSuggestInput = {
  /** ISO time used when the photo has no timestamp. */
  now?: string;
  photo?: PhotoMeta;
  /** Rotates which three lines are shown. */
  variant?: number;
};

export type CaptionSource = 'local' | 'llm';

export type CaptionSuggestResult = {
  suggestions: string[];
  source: CaptionSource;
  /** Set when a model call was attempted and local rules were used instead. */
  fallback?: boolean;
  model?: string;
};

const KST = 'Asia/Seoul';
const WEEKDAY_KO: Record<string, string> = {
  Sun: '일요일',
  Mon: '월요일',
  Tue: '화요일',
  Wed: '수요일',
  Thu: '목요일',
  Fri: '금요일',
  Sat: '토요일',
};

type Scene = {
  month: number;
  day: number;
  weekday: string;
  weekend: boolean;
  season: string;
  timeOfDay: string;
  orientation: string | null;
  keyword: string | null;
  dateFromPhoto: boolean;
};

export function localCaptionSuggestions(input: CaptionSuggestInput = {}): string[] {
  const scene = readScene(input);
  const pool = buildPool(scene);
  const start = Math.abs(Math.trunc(input.variant ?? 0)) % pool.length;
  const picked: string[] = [];
  for (let i = 0; i < pool.length && picked.length < 3; i += 1) {
    const line = pool[(start + i) % pool.length];
    if (line && !picked.includes(line)) picked.push(line);
  }
  return picked;
}

/**
 * Append a caption suggestion chip to the current caption text.
 * Empty / whitespace-only captions are replaced; otherwise a single space
 * separates (or appends after a trailing newline without an extra space).
 */
export function appendCaptionSuggestion(
  existing: string,
  suggestion: string,
  maxLength: number,
): string {
  const limit = Number.isFinite(maxLength) && maxLength > 0 ? Math.trunc(maxLength) : 0;
  if (limit <= 0) return '';

  const suggestionText = String(suggestion ?? '');
  if (!suggestionText) return String(existing ?? '').slice(0, limit);

  const current = String(existing ?? '');
  if (current.trim().length === 0) return suggestionText.slice(0, limit);

  let next: string;
  if (/(?:\r\n|\n|\r)$/.test(current)) {
    next = current + suggestionText;
  } else if (/[ \t]$/.test(current)) {
    next = current.replace(/[ \t]+$/, '') + ' ' + suggestionText;
  } else {
    next = current + ' ' + suggestionText;
  }
  return next.slice(0, limit);
}

type LlmEnv = {
  apiKey?: string;
  baseUrl?: string;
  model?: string;
  fetchImpl?: typeof fetch;
};

export async function suggestCaptions(
  input: CaptionSuggestInput,
  _env: LlmEnv = readLlmEnv(),
): Promise<CaptionSuggestResult> {
  // Intentionally local-only: never forward photo metadata to a third-party model.
  void _env;
  return { suggestions: localCaptionSuggestions(input), source: 'local' };
}

export function readLlmEnv(): LlmEnv {
  return {
    apiKey: undefined,
    baseUrl: undefined,
    model: undefined,
  };
}

function readScene(input: CaptionSuggestInput): Scene {
  const photo = input.photo;
  const stamped = photo?.takenAt ? new Date(photo.takenAt) : null;
  const when =
    stamped && !Number.isNaN(stamped.getTime())
      ? stamped
      : new Date(input.now && !Number.isNaN(Date.parse(input.now)) ? input.now : Date.now());
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: KST,
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    weekday: 'short',
    hour: 'numeric',
    hourCycle: 'h23',
  }).formatToParts(when);
  const num = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? '0');
  const weekdayEn = parts.find((p) => p.type === 'weekday')?.value ?? 'Mon';
  const month = num('month');
  const hour = num('hour');
  const weekday = WEEKDAY_KO[weekdayEn] ?? '오늘';
  return {
    month,
    day: num('day'),
    weekday,
    weekend: weekday === '토요일' || weekday === '일요일',
    season: seasonOf(month),
    timeOfDay: timeOf(hour),
    orientation: orientationOf(photo?.width, photo?.height),
    keyword: keywordOf(photo?.fileName),
    dateFromPhoto: Boolean(stamped && !Number.isNaN(stamped.getTime())),
  };
}

function seasonOf(month: number): string {
  if (month >= 3 && month <= 5) return '봄';
  if (month >= 6 && month <= 8) return '여름';
  if (month >= 9 && month <= 11) return '가을';
  return '겨울';
}

function timeOf(hour: number): string {
  if (hour >= 5 && hour < 11) return '아침';
  if (hour >= 11 && hour < 17) return '낮';
  if (hour >= 17 && hour < 21) return '저녁';
  return '밤';
}

function orientationOf(width?: number, height?: number): string | null {
  if (!width || !height || width < 1 || height < 1) return null;
  const ratio = width / height;
  if (ratio > 0.92 && ratio < 1.08) return '정사각형';
  return height > width ? '세로' : '가로';
}

function keywordOf(fileName?: string): string | null {
  if (!fileName) return null;
  const name = fileName.toLowerCase();
  const table: [RegExp, string][] = [
    [/coffee|카페|커피/, '커피가 있던 자리'],
    [/sunset|노을/, '노을이 남던 하늘'],
    [/sky|하늘|cloud/, '하늘이 넓던 하루'],
    [/rain|비|umbrella/, '비 오던 날'],
    [/snow|눈/, '눈이 내리던 날'],
    [/sea|ocean|바다|beach/, '바다가 보이던 자리'],
    [/cat|고양이/, '고양이와 있던 시간'],
    [/dog|강아지/, '강아지와 걸은 길'],
    [/flower|꽃|blossom/, '꽃이 있던 자리'],
    [/food|meal|lunch|dinner|밥|김밥/, '오늘 먹은 한 끼'],
    [/night|야경|neon/, '밤의 불빛'],
  ];
  for (const [pattern, line] of table) {
    if (pattern.test(name)) return line;
  }
  return null;
}

function buildPool(scene: Scene): string[] {
  const date = `${scene.month}월 ${scene.day}일`;
  const mood =
    scene.timeOfDay === '아침'
      ? '하루를 여는 한 장'
      : scene.timeOfDay === '낮'
        ? '한낮을 이렇게 남긴다'
        : scene.timeOfDay === '저녁'
          ? '하루의 끝자락'
          : '조용한 밤의 한 장';
  const frame = scene.orientation
    ? `${scene.orientation}으로 담은 ${scene.season}`
    : `${scene.season}의 빛으로 남긴 하루`;
  const lines = [
    `${date}, ${scene.season} ${scene.timeOfDay}의 한 장.`,
    scene.weekend
      ? `${scene.weekday}. 느린 ${scene.season}의 주말.`
      : `${scene.weekday}. ${mood}.`,
    scene.keyword ? `${date}. ${scene.keyword}.` : `${frame}.`,
    scene.dateFromPhoto
      ? `사진에 남은 ${date}, ${scene.timeOfDay}.`
      : `${scene.timeOfDay}의 ${scene.season}을 한 장으로.`,
    scene.keyword
      ? `${scene.keyword}. ${mood}.`
      : `${date}의 ${scene.season}, ${mood}.`,
  ];
  return [...new Set(lines.map((line) => line.replace(/\s+/g, ' ').trim()))];
}
