import { newId } from '@/lib/server/crypto';
import { sql } from '@/lib/server/db';
import { assertCanPost } from '@/lib/server/email/verification';
import { ALLOWED_IMAGE_TYPES, detectImageMime } from '@/lib/server/imageBytes';
import { kstDayKey } from '@/lib/server/kst';
import { assertCanStoreImage } from '@/lib/server/limits';
import { clientIp, hitRateLimit } from '@/lib/server/rateLimit';
import { requireUser } from '@/lib/server/session';
import { getTodayLock, getTodayPost, mapTodayPost } from '@/lib/server/today';
import {
  clampText,
  MAX_CAPTION_LEN,
  MAX_IMAGE_BYTES,
} from '@/lib/server/validation';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Cap replace-before-confirm uploads so one account cannot churn 4MB blobs. */
const UPLOAD_USER_LIMIT = 8;
const UPLOAD_IP_LIMIT = 20;
const UPLOAD_WINDOW_MS = 15 * 60 * 1000;

export async function GET() {
  const me = await requireUser();
  if (me instanceof Response) return me;
  const dayKey = kstDayKey();
  const lock = await getTodayLock(me.id, dayKey);
  const post = await getTodayPost(me.id, dayKey);
  return Response.json(
    {
      dayKey,
      locked: Boolean(lock),
      confirmedAt: lock?.confirmed_at ?? post?.confirmed_at ?? null,
      post: post ? mapTodayPost(post) : null,
      canUpload: !lock && !post?.confirmed_at,
      canEdit: Boolean(post) && !post?.confirmed_at && !lock,
      canConfirm: Boolean(post) && !post?.confirmed_at && !lock,
      canDelete: Boolean(post),
    },
    { headers: { 'cache-control': 'private, no-store' } },
  );
}

export async function POST(request: Request) {
  const me = await requireUser();
  if (me instanceof Response) return me;

  const blocked = await assertCanPost(me.id);
  if (blocked) return blocked;

  const dayKey = kstDayKey();
  const lock = await getTodayLock(me.id, dayKey);
  if (lock) {
    return Response.json(
      { error: '오늘 사진을 이미 확정했어요. 삭제 후에도 다시 올릴 수 없어요.' },
      { status: 403 },
    );
  }

  const ip = clientIp(request);
  const userHit = await hitRateLimit({
    bucketKey: `upload:today:user:${me.id}`,
    limit: UPLOAD_USER_LIMIT,
    windowMs: UPLOAD_WINDOW_MS,
  });
  const ipHit = await hitRateLimit({
    bucketKey: `upload:today:ip:${ip}`,
    limit: UPLOAD_IP_LIMIT,
    windowMs: UPLOAD_WINDOW_MS,
  });
  if (!userHit.ok || !ipHit.ok) {
    const retry = !userHit.ok ? userHit.retryAfterSec : ipHit.ok ? 60 : ipHit.retryAfterSec;
    return Response.json(
      { error: '시도가 너무 많아요. 잠시 후 다시 시도해 주세요.' },
      { status: 429, headers: { 'retry-after': String(retry) } },
    );
  }

  // Require Content-Length and reject oversized bodies before buffering multipart.
  const lengthHeader = request.headers.get('content-length');
  const contentLength = lengthHeader == null ? NaN : Number(lengthHeader);
  const maxBody = MAX_IMAGE_BYTES + 256 * 1024; // image + multipart overhead
  if (!Number.isFinite(contentLength) || contentLength < 0) {
    return Response.json(
      { error: '업로드 크기 정보가 없어요. 다시 시도해 주세요.' },
      { status: 411 },
    );
  }
  if (contentLength > maxBody) {
    return Response.json(
      { error: '이미지 크기는 4MB 이하여야 해요.' },
      { status: 413 },
    );
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return Response.json({ error: '잘못된 요청이에요.' }, { status: 400 });
  }

  const file = form.get('image');
  const caption = clampText(String(form.get('caption') ?? ''), MAX_CAPTION_LEN);
  const hideLikeCount = String(form.get('hideLikeCount') ?? '') === '1';
  const commentsDisabled = String(form.get('commentsDisabled') ?? '') === '1';
  const hasFile = file instanceof File;

  const existing = await getTodayPost(me.id, dayKey);
  if (existing?.confirmed_at) {
    return Response.json(
      { error: '확정된 사진은 수정할 수 없어요.' },
      { status: 403 },
    );
  }

  const now = new Date().toISOString();

  if (existing && !hasFile) {
    await sql(
      `UPDATE posts SET caption = $1, updated_at = $2,
              hide_like_count = $3, comments_disabled = $4
       WHERE id = $5 AND author_id = $6 AND confirmed_at IS NULL`,
      [caption, now, hideLikeCount, commentsDisabled, existing.id, me.id],
    );
    const still = await getTodayPost(me.id, dayKey);
    if (!still) {
      return Response.json({ error: '확정된 사진은 수정할 수 없어요.' }, { status: 403 });
    }
    return Response.json(
      { post: mapTodayPost(still) },
      { headers: { 'cache-control': 'private, no-store' } },
    );
  }

  if (!(file instanceof File)) {
    return Response.json({ error: '사진을 선택해 주세요.' }, { status: 400 });
  }
  if (file.size <= 0 || file.size > MAX_IMAGE_BYTES) {
    return Response.json({ error: '이미지 크기는 4MB 이하여야 해요.' }, { status: 400 });
  }

  const bytes = Buffer.from(await file.arrayBuffer());
  // Enforce byte length after buffering (client File.size / Content-Type are untrusted).
  if (bytes.length <= 0 || bytes.length > MAX_IMAGE_BYTES) {
    return Response.json({ error: '이미지 크기는 4MB 이하여야 해요.' }, { status: 400 });
  }
  const contentType = detectImageMime(bytes);
  if (!contentType || !ALLOWED_IMAGE_TYPES.has(contentType)) {
    return Response.json({ error: '지원하지 않는 이미지예요.' }, { status: 400 });
  }

  let additionalBytes = bytes.length;
  if (existing) {
    const oldSize = await sql<{ c: string }>(
      `SELECT COALESCE(octet_length(bytes), 0)::text AS c FROM media WHERE id = $1 AND owner_id = $2`,
      [existing.media_id, me.id],
    );
    additionalBytes = Math.max(0, bytes.length - Number(oldSize[0]?.c ?? 0));
  }
  const storageErr = await assertCanStoreImage(me.id, additionalBytes);
  if (storageErr) return Response.json({ error: storageErr }, { status: 507 });

  const mediaId = newId('m');

  if (existing) {
    const postId = existing.id;
    const oldMedia = existing.media_id;
    await sql(
      `INSERT INTO media (id, owner_id, content_type, bytes) VALUES ($1, $2, $3, $4)`,
      [mediaId, me.id, contentType, bytes],
    );
    await sql(
      `UPDATE posts SET media_id = $1, caption = $2, updated_at = $3,
              hide_like_count = $4, comments_disabled = $5
       WHERE id = $6 AND author_id = $7 AND confirmed_at IS NULL`,
      [mediaId, caption, now, hideLikeCount, commentsDisabled, postId, me.id],
    );
    const still = await getTodayPost(me.id, dayKey);
    if (!still || still.media_id !== mediaId) {
      await sql(`DELETE FROM media WHERE id = $1 AND owner_id = $2`, [mediaId, me.id]);
      return Response.json({ error: '확정된 사진은 수정할 수 없어요.' }, { status: 403 });
    }
    await sql(`DELETE FROM media WHERE id = $1 AND owner_id = $2`, [oldMedia, me.id]);
    return Response.json(
      { post: mapTodayPost(still) },
      { headers: { 'cache-control': 'private, no-store' } },
    );
  }

  const postId = newId('p');
  await sql(
    `INSERT INTO media (id, owner_id, content_type, bytes) VALUES ($1, $2, $3, $4)`,
    [mediaId, me.id, contentType, bytes],
  );
  await sql(
    `INSERT INTO posts (id, author_id, day_key, media_id, caption, created_at, updated_at,
                        hide_like_count, comments_disabled)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
    [postId, me.id, dayKey, mediaId, caption, now, now, hideLikeCount, commentsDisabled],
  );

  const created = await getTodayPost(me.id, dayKey);
  return Response.json(
    { post: created ? mapTodayPost(created) : null },
    { status: 201, headers: { 'cache-control': 'private, no-store' } },
  );
}

export async function DELETE() {
  const me = await requireUser();
  if (me instanceof Response) return me;
  const dayKey = kstDayKey();
  const rows = await sql<{ id: string; media_id: string; confirmed_at: string | null }>(
    `SELECT id, media_id, confirmed_at::text AS confirmed_at
     FROM posts WHERE author_id = $1 AND day_key = $2 LIMIT 1`,
    [me.id, dayKey],
  );
  if (!rows[0]) {
    return Response.json({ error: '오늘 올린 사진이 없어요.' }, { status: 404 });
  }
  // If confirmed, keep/ensure day lock so re-upload stays blocked after delete.
  if (rows[0].confirmed_at) {
    await sql(
      `INSERT INTO daily_shot_locks (user_id, day_key, confirmed_at)
       VALUES ($1, $2, $3)
       ON CONFLICT (user_id, day_key) DO NOTHING`,
      [me.id, dayKey, rows[0].confirmed_at],
    );
  }
  await sql(`DELETE FROM posts WHERE id = $1 AND author_id = $2`, [rows[0].id, me.id]);
  await sql(`DELETE FROM media WHERE id = $1 AND owner_id = $2`, [rows[0].media_id, me.id]);
  return Response.json({ ok: true }, { headers: { 'cache-control': 'private, no-store' } });
}
