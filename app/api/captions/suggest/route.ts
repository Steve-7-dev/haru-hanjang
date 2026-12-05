import { kstDayKey } from '@/lib/server/kst';
import { hitRateLimit } from '@/lib/server/rateLimit';
import { requireUser } from '@/lib/server/session';
import {
  localCaptionSuggestions,
  suggestCaptions,
  type PhotoMeta,
} from '@/lib/captionSuggest';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Soft caps to protect hosted LLM spend. Local fallback never needs a key. */
const PER_MIN = 8;
const PER_DAY = 40;

/**
 * Suggest 2–3 captions.
 * A model is called only when CAPTION_LLM_API_KEY or OPENAI_API_KEY is set
 * and the caller is under rate/daily caps. Otherwise local rules are used.
 * The photo file itself is never sent.
 */
export async function POST(request: Request) {
  const me = await requireUser();
  if (me instanceof Response) return me;

  let body: { variant?: unknown; photo?: PhotoMeta } = {};
  try {
    body = (await request.json()) as { variant?: unknown; photo?: PhotoMeta };
  } catch {
    body = {};
  }

  const photo = sanitizePhoto(body.photo);
  const variant = Number.isFinite(Number(body.variant)) ? Number(body.variant) : 0;
  const day = kstDayKey();

  const perMin = await hitRateLimit({
    bucketKey: `caption:user:${me.id}:min`,
    limit: PER_MIN,
    windowMs: 60_000,
  });
  const perDay = await hitRateLimit({
    bucketKey: `caption:user:${me.id}:day:${day}`,
    limit: PER_DAY,
    windowMs: 24 * 60 * 60 * 1000,
  });

  if (!perMin.ok || !perDay.ok) {
    const local = localCaptionSuggestions({ variant, photo });
    return Response.json(
      {
        suggestions: local,
        source: 'local',
        fallback: true,
        model: null,
        limited: true,
      },
      {
        status: 200,
        headers: {
          'cache-control': 'private, no-store',
          'retry-after': String(
            !perMin.ok ? perMin.retryAfterSec : !perDay.ok ? perDay.retryAfterSec : 60,
          ),
        },
      },
    );
  }

  const result = await suggestCaptions({ variant, photo });

  return Response.json(
    {
      suggestions: result.suggestions,
      source: result.source,
      fallback: Boolean(result.fallback),
      model: result.model ?? null,
      limited: false,
    },
    { headers: { 'cache-control': 'private, no-store' } },
  );
}

function sanitizePhoto(photo: PhotoMeta | undefined): PhotoMeta | undefined {
  if (!photo || typeof photo !== 'object') return undefined;
  const width = finite(photo.width);
  const height = finite(photo.height);
  const byteSize = finite(photo.byteSize);
  return {
    fileName: clip(photo.fileName, 180),
    mimeType: clip(photo.mimeType, 80),
    width: width && width > 0 && width < 20000 ? width : undefined,
    height: height && height > 0 && height < 20000 ? height : undefined,
    byteSize: byteSize && byteSize > 0 && byteSize < 50_000_000 ? byteSize : undefined,
    takenAt: clip(photo.takenAt, 40),
  };
}

function finite(value: unknown): number | undefined {
  const n = typeof value === 'number' ? value : Number.NaN;
  return Number.isFinite(n) ? n : undefined;
}

function clip(value: unknown, max: number): string | undefined {
  if (typeof value !== 'string') return undefined;
  const text = value.trim().slice(0, max);
  return text || undefined;
}
