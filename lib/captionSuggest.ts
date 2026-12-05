/**
 * Caption ideas for today's one photo.
 *
 * Local rules (date, weekday, season, photo metadata) always work.
 * A hosted model is used only when CAPTION_LLM_API_KEY or OPENAI_API_KEY
 * is already set in the environment. This module never creates an account
 * or asks for a new key.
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

type LlmEnv = {
  apiKey?: string;
  baseUrl?: string;
  model?: string;
  fetchImpl?: typeof fetch;
};

export async function suggestCaptions(
  input: CaptionSuggestInput,
  env: LlmEnv = readLlmEnv(),
): Promise<CaptionSuggestResult> {
  const local = localCaptionSuggestions(input);
  const apiKey = env.apiKey?.trim() ?? '';
  if (!apiKey) return { suggestions: local, source: 'local' };

  const model = env.model?.trim() || 'gpt-4o-mini';
  const base = (env.baseUrl?.trim() || 'https://api.openai.com/v1').replace(/\/$/, '');
  const scene = readScene(input);
  try {
    const fetchImpl = env.fetchImpl ?? fetch;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    let response: Response;
    try {
      response = await fetchImpl(`${base}/chat/completions`, {
        method: 'POST',
        signal: controller.signal,
        headers: {
          authorization: `Bearer ${apiKey}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          model,
          temperature: 0.7,
          max_tokens: 180,
          messages: [
            {
              role: 'system',
              content:
                '하루 한 장 사진 일기의 한국어 캡션을 3개 제안한다. 해시태그, 따옴표, 이모지는 넣지 않는다. 각 문장은 40자 이내. 사진 파일 원문은 받지 않고, 주어진 날짜·요일·계절·사진 정보만 사용한다. 반드시 {"suggestions":["...","...","..."]} JSON만 반환한다.',
            },
            { role: 'user', content: JSON.stringify(scene) },
          ],
        }),
      });
    } finally {
      clearTimeout(timer);
    }
    if (!response.ok) return { suggestions: local, source: 'local', fallback: true };
    const payload = (await response.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    const text = payload.choices?.[0]?.message?.content ?? '';
    const suggestions = parseSuggestions(text);
    if (suggestions.length < 2) return { suggestions: local, source: 'local', fallback: true };
    return { suggestions: suggestions.slice(0, 3), source: 'llm', model };
  } catch {
    return { suggestions: local, source: 'local', fallback: true };
  }
}

export function readLlmEnv(): LlmEnv {
  return {
    apiKey: process.env.CAPTION_LLM_API_KEY || process.env.OPENAI_API_KEY,
    baseUrl: process.env.CAPTION_LLM_BASE_URL,
    model: process.env.CAPTION_LLM_MODEL,
  };
}

function parseSuggestions(text: string): string[] {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) return [];
  try {
    const parsed = JSON.parse(text.slice(start, end + 1)) as { suggestions?: unknown };
    if (!Array.isArray(parsed.suggestions)) return [];
    return parsed.suggestions
      .filter((item): item is string => typeof item === 'string')
      .map((item) => item.replace(/\s+/g, ' ').trim())
      .filter((item) => item.length > 0 && item.length <= 80)
      .slice(0, 3);
  } catch {
    return [];
  }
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
