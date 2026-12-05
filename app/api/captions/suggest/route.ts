import { suggestCaptions, type PhotoMeta } from '@/lib/captionSuggest';
import { requireUser } from '@/lib/server/session';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Suggest 2–3 captions.
 * A model is called only when CAPTION_LLM_API_KEY or OPENAI_API_KEY is set.
 * Otherwise (and if that call fails) local date/season/photo rules are used.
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
  const result = await suggestCaptions({ variant, photo });

  return Response.json(
    {
      suggestions: result.suggestions,
      source: result.source,
      fallback: Boolean(result.fallback),
      model: result.model ?? null,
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
