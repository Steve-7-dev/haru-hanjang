import { newId } from '@/lib/server/crypto';
import { sql } from '@/lib/server/db';
import { detectImageMime } from '@/lib/server/imageBytes';
import { resizeAvatarBytes } from '@/lib/server/imageResize';
import { warmMediaThumbs } from '@/lib/server/mediaThumbs';
import { assertCanStoreImage } from '@/lib/server/limits';
import { clientIp, hitRateLimit } from '@/lib/server/rateLimit';
import { getSessionUser, publicUser, requireUser } from '@/lib/server/session';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_AVATAR_BYTES = 8 * 1024 * 1024;

async function currentAvatar(userId: string): Promise<string | null> {
  const rows = await sql<{ avatar_media_id: string | null }>(
    `SELECT avatar_media_id FROM users WHERE id = $1 LIMIT 1`,
    [userId],
  );
  return rows[0]?.avatar_media_id ?? null;
}

export async function POST(request: Request) {
  const me = await requireUser();
  if (me instanceof Response) return me;

  const hit = await hitRateLimit({
    bucketKey: `avatar:user:${me.id}`,
    limit: 20,
    windowMs: 15 * 60 * 1000,
  });
  const ipHit = await hitRateLimit({
    bucketKey: `avatar:ip:${clientIp(request)}`,
    limit: 40,
    windowMs: 15 * 60 * 1000,
  });
  if (!hit.ok || !ipHit.ok) {
    return Response.json({ error: '시도가 너무 많아요. 잠시 후 다시 시도해 주세요.' }, { status: 429 });
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return Response.json({ error: '잘못된 요청이에요.' }, { status: 400 });
  }
  const file = form.get('image');
  if (!(file instanceof File)) {
    return Response.json({ error: '사진을 선택해 주세요.' }, { status: 400 });
  }
  const bytes = Buffer.from(await file.arrayBuffer());
  if (bytes.length <= 0) {
    return Response.json({ error: '사진을 선택해 주세요.' }, { status: 400 });
  }
  if (bytes.length > MAX_AVATAR_BYTES) {
    return Response.json({ error: '사진이 너무 커요. 8MB 이하로 올려 주세요.' }, { status: 400 });
  }
  const detected = detectImageMime(bytes);
  if (!detected) {
    return Response.json({ error: 'JPEG, PNG, WebP, GIF 사진만 올릴 수 있어요.' }, { status: 400 });
  }

  let storedBytes = bytes;
  let contentType = detected;
  try {
    const resized = await resizeAvatarBytes(bytes, detected);
    storedBytes = Buffer.from(resized.bytes);
    contentType = resized.contentType;
  } catch {
    return Response.json({ error: '사진을 처리하지 못했어요.' }, { status: 400 });
  }

  const previous = await currentAvatar(me.id);
  let additional = storedBytes.length;
  if (previous) {
    const oldSize = await sql<{ c: string }>(
      `SELECT COALESCE(octet_length(bytes), 0)::text AS c FROM media WHERE id = $1 AND owner_id = $2`,
      [previous, me.id],
    );
    additional = Math.max(0, storedBytes.length - Number(oldSize[0]?.c ?? 0));
  }
  const storageErr = await assertCanStoreImage(me.id, additional);
  if (storageErr) return Response.json({ error: storageErr }, { status: 507 });

  const mediaId = newId('m');
  await sql(`INSERT INTO media (id, owner_id, content_type, bytes) VALUES ($1, $2, $3, $4)`, [
    mediaId,
    me.id,
    contentType,
    storedBytes,
  ]);
  await sql(`UPDATE users SET avatar_media_id = $1 WHERE id = $2`, [mediaId, me.id]);
  if (previous && previous !== mediaId) {
    await sql(`DELETE FROM media WHERE id = $1 AND owner_id = $2`, [previous, me.id]);
  }
  await warmMediaThumbs(mediaId, storedBytes, contentType);

  const fresh = await getSessionUser();
  if (!fresh) return Response.json({ error: '로그인이 필요해요.' }, { status: 401 });
  return Response.json({ user: publicUser(fresh) }, { headers: { 'cache-control': 'private, no-store' } });
}

export async function DELETE() {
  const me = await requireUser();
  if (me instanceof Response) return me;
  const previous = await currentAvatar(me.id);
  await sql(`UPDATE users SET avatar_media_id = NULL WHERE id = $1`, [me.id]);
  if (previous) {
    await sql(`DELETE FROM media WHERE id = $1 AND owner_id = $2`, [previous, me.id]);
  }
  const fresh = await getSessionUser();
  if (!fresh) return Response.json({ error: '로그인이 필요해요.' }, { status: 401 });
  return Response.json({ user: publicUser(fresh) }, { headers: { 'cache-control': 'private, no-store' } });
}
