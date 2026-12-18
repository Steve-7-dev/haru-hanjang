import { notifyUser } from '@/lib/server/accountSettings';
import { assertCanEngage } from '@/lib/server/email/verification';
import { sql } from '@/lib/server/db';
import { getAccessiblePost } from '@/lib/server/postAccess';
import { requireUser } from '@/lib/server/session';
import { canSeeLikeCount } from '@/lib/server/userPrefs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Ctx = { params: Promise<{ id: string }> };

export async function POST(_request: Request, ctx: Ctx) {
  const me = await requireUser();
  if (me instanceof Response) return me;
  const blocked = await assertCanEngage(me.id);
  if (blocked) return blocked;
  const { id: postId } = await ctx.params;

  const post = await getAccessiblePost(postId, me.id);
  if (!post) {
    return Response.json({ error: '게시물을 찾을 수 없어요.' }, { status: 404 });
  }

  const existing = await sql(
    `SELECT 1 FROM likes WHERE post_id = $1 AND user_id = $2 LIMIT 1`,
    [postId, me.id],
  );
  if (existing.length) {
    await sql(`DELETE FROM likes WHERE post_id = $1 AND user_id = $2`, [postId, me.id]);
  } else {
    await sql(`INSERT INTO likes (post_id, user_id) VALUES ($1, $2)`, [postId, me.id]);
    const name = (me.displayName || me.username || '').trim() || '누군가';
    await notifyUser({
      userId: post.author_id,
      type: 'like',
      actorId: me.id,
      postId: post.id,
      text: `${name}님이 회원님의 하루한장을 좋아해요.`,
    });
  }

  const liked = await sql(
    `SELECT 1 FROM likes WHERE post_id = $1 AND user_id = $2 LIMIT 1`,
    [postId, me.id],
  );
  const likedByMe = liked.length > 0;
  const canSeeLikes = canSeeLikeCount({
    viewerId: me.id,
    authorId: post.author_id,
    postHides: Boolean(post.hide_like_count),
    authorHides: Boolean(post.author_hide_like_counts),
  });

  if (!canSeeLikes) {
    return Response.json(
      { likedByMe },
      { headers: { 'cache-control': 'private, no-store' } },
    );
  }

  const countRows = await sql<{ c: string }>(
    `SELECT COUNT(*)::text AS c FROM likes WHERE post_id = $1`,
    [postId],
  );

  return Response.json(
    { likedByMe, likeCount: Number(countRows[0]?.c ?? 0) },
    { headers: { 'cache-control': 'private, no-store' } },
  );
}
