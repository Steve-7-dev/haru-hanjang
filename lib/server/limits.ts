import { sql } from '@/lib/server/db';

/** Soft product caps — overridable in env for tests / ops. */
export const MAX_ACCOUNTS = Math.max(1, Number(process.env.MAX_ACCOUNTS || 5000) || 5000);
/** Per-user total image storage budget (not a per-file limit). */
export const MAX_USER_IMAGE_BYTES = Math.max(
  4 * 1024 * 1024,
  Number(process.env.MAX_USER_IMAGE_BYTES || 400 * 1024 * 1024) || 400 * 1024 * 1024,
);
/** Shared Postgres blob budget across all users. */
export const MAX_TOTAL_IMAGE_BYTES = Math.max(
  MAX_USER_IMAGE_BYTES,
  Number(process.env.MAX_TOTAL_IMAGE_BYTES || 5 * 1024 * 1024 * 1024) || 5 * 1024 * 1024 * 1024,
);
/**
 * Today's-post multipart cap. Per-file product size is still unbounded up to the
 * user's remaining storage budget; this only stops unbounded request buffering.
 */
export const TODAY_UPLOAD_MULTIPART_OVERHEAD = 1024 * 1024;
const TODAY_UPLOAD_BODY_DEFAULT = MAX_USER_IMAGE_BYTES + TODAY_UPLOAD_MULTIPART_OVERHEAD;
const todayUploadBodyEnv = Number(process.env.MAX_TODAY_UPLOAD_BODY_BYTES || '');
export const MAX_TODAY_UPLOAD_BODY_BYTES =
  Number.isFinite(todayUploadBodyEnv) && todayUploadBodyEnv > 0
    ? todayUploadBodyEnv
    : TODAY_UPLOAD_BODY_DEFAULT;

export const ERR_ACCOUNT_CAP = '가입 가능 인원이 가득 찼어요. 잠시 후 다시 시도해 주세요.';
export const ERR_USER_STORAGE =
  '내 사진 저장 공간이 부족해요. 오래된 사진을 삭제한 뒤 다시 올려 주세요.';
export const ERR_TOTAL_STORAGE =
  '전체 사진 저장 공간이 가득 찼어요. 잠시 후 다시 시도해 주세요.';
export const ERR_UPLOAD_TOO_LARGE =
  '업로드 용량이 너무 커요. 저장 공간 한도 안에서 올려 주세요.';

export async function assertCanRegister(): Promise<string | null> {
  const rows = await sql<{ c: string }>(`SELECT COUNT(*)::text AS c FROM users`);
  const count = Number(rows[0]?.c ?? 0);
  if (count >= MAX_ACCOUNTS) return ERR_ACCOUNT_CAP;
  return null;
}

export async function assertCanStoreImage(
  ownerId: string,
  nextBytes: number,
): Promise<string | null> {
  if (nextBytes <= 0) return null;
  const userRows = await sql<{ c: string }>(
    `SELECT COALESCE(SUM(octet_length(bytes)), 0)::text AS c FROM media WHERE owner_id = $1`,
    [ownerId],
  );
  const userUsed = Number(userRows[0]?.c ?? 0);
  if (userUsed + nextBytes > MAX_USER_IMAGE_BYTES) return ERR_USER_STORAGE;

  const totalRows = await sql<{ c: string }>(
    `SELECT COALESCE(SUM(octet_length(bytes)), 0)::text AS c FROM media`,
  );
  const totalUsed = Number(totalRows[0]?.c ?? 0);
  if (totalUsed + nextBytes > MAX_TOTAL_IMAGE_BYTES) return ERR_TOTAL_STORAGE;
  return null;
}
