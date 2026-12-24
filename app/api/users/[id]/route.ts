import { isBlockedEither } from '@/lib/server/accountSettings';
import { avatarUrl } from '@/lib/server/avatar';
import { loadConsistencyStats } from '@/lib/server/consistency';
import { sql } from '@/lib/server/db';
import { requireUser } from '@/lib/server/session';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_request: Request, ctx: Ctx) {
  const me = await requireUser();
  if (me instanceof Response) return me;
  const { id } = await ctx.params;

  const rows = await sql<{
    id: string;
    username: string;
    display_name: string;
    bio: string;
    is_private: boolean;
    avatar_media_id: string | null;
  }>(
    `SELECT id, username, display_name, bio, is_private, avatar_media_id
     FROM users WHERE id = $1 LIMIT 1`,
    [id],
  );
  const row = rows[0];
  if (!row) {
    return Response.json({ error: '사용자를 찾을 수 없어요.' }, { status: 404 });
  }
  if (await isBlockedEither(me.id, row.id)) {
    return Response.json({ error: '권한이 없어요.' }, { status: 403 });
  }

  const nickname = (row.display_name || row.username || '').trim() || row.username;
  const isSelf = row.id === me.id;
  const isPrivate = Boolean(row.is_private);
  const hidden = !isSelf && isPrivate;

  const followRows = await sql<{ following: boolean; follower: boolean; followers: string; following_count: string }>(
    `SELECT
       EXISTS(SELECT 1 FROM follows WHERE follower_id = $1 AND following_id = $2) AS following,
       EXISTS(SELECT 1 FROM follows WHERE follower_id = $2 AND following_id = $1) AS follower,
       (SELECT COUNT(*)::text FROM follows WHERE following_id = $2) AS followers,
       (SELECT COUNT(*)::text FROM follows WHERE follower_id = $2) AS following_count`,
    [me.id, row.id],
  );

  const stats = hidden
    ? { streakDays: 0, yearCount: 0, totalCount: 0 }
    : await loadConsistencyStats(row.id, { confirmedOnly: !isSelf });

  return Response.json(
    {
      user: {
        id: row.id,
        username: row.username,
        displayName: nickname,
        nickname,
        bio: hidden ? '' : row.bio,
        isPrivate,
        avatarUri: avatarUrl(row.id, row.avatar_media_id),
      },
      isSelf,
      privateHidden: hidden,
      following: Boolean(followRows[0]?.following),
      followerCount: Number(followRows[0]?.followers ?? 0),
      followingCount: Number(followRows[0]?.following_count ?? 0),
      streakDays: stats.streakDays,
      yearCount: stats.yearCount,
      totalCount: stats.totalCount,
    },
    { headers: { 'cache-control': 'private, no-store' } },
  );
}
