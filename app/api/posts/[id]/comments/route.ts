import { notBlockedSql, notifyUser } from '@/lib/server/accountSettings';
import { avatarUrl } from '@/lib/server/avatar';
import { newId } from '@/lib/server/crypto';
import { sql } from '@/lib/server/db';
import { assertCanEngage } from '@/lib/server/email/verification';
import { getAccessiblePost } from '@/lib/server/postAccess';
import { clientIp, hitRateLimit } from '@/lib/server/rateLimit';
import { requireUser } from '@/lib/server/session';
import { commentGate } from '@/lib/server/userPrefs';
import { clampText, MAX_COMMENT_LEN } from '@/lib/server/validation';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Ctx = { params: Promise<{ id: string }> };

const COMMENT_WINDOW_MS = 15 * 60 * 1000;
const COMMENT_USER_LIMIT = 40;
const COMMENT_IP_LIMIT = 80;

export async function GET(_request: Request, ctx: Ctx) {
  const me = await requireUser();
  if (me instanceof Response) return me;
  const { id: postId } = await ctx.params;

  const post = await getAccessiblePost(postId, me.id);
  if (!post) {
    return Response.json({ error: '게시물을 찾을 수 없어요.' }, { status: 404 });
  }

  const gate = commentGate({
    viewerId: me.id,
    authorId: post.author_id,
    commentsDisabled: Boolean(post.comments_disabled),
    policy: post.comments_policy,
    viewerFollows: Boolean(post.viewer_follows),
  });

  const rows = await sql<{
    id: string;
    author_id: string;
    body: string;
    created_at: string;
    username: string;
    display_name: string;
    avatar_media_id: string | null;
  }>(
    `SELECT c.id, c.author_id, c.body, c.created_at::text, u.username, u.display_name, u.avatar_media_id
     FROM comments c
     JOIN users u ON u.id = c.author_id
     WHERE c.post_id = $1
       AND ${notBlockedSql('$2', 'c.author_id')}
     ORDER BY c.created_at ASC`,
    [postId, me.id],
  );

  return Response.json(
    {
      canComment: gate.canComment,
      commentGateLabel: gate.label,
      comments: rows.map((r) => ({
        id: r.id,
        postId,
        authorId: r.author_id,
        text: r.body,
        createdAt: r.created_at,
        author: {
          id: r.author_id,
          username: r.username,
          displayName: r.display_name || r.username,
          nickname: r.display_name || r.username,
          avatarUri: avatarUrl(r.author_id, r.avatar_media_id),
        },
      })),
    },
    { headers: { 'cache-control': 'private, no-store' } },
  );
}

export async function POST(request: Request, ctx: Ctx) {
  const me = await requireUser();
  if (me instanceof Response) return me;
  const blocked = await assertCanEngage(me.id);
  if (blocked) return blocked;
  const { id: postId } = await ctx.params;

  const userHit = await hitRateLimit({
    bucketKey: `comment:user:${me.id}`,
    limit: COMMENT_USER_LIMIT,
    windowMs: COMMENT_WINDOW_MS,
  });
  const ipHit = await hitRateLimit({
    bucketKey: `comment:ip:${clientIp(request)}`,
    limit: COMMENT_IP_LIMIT,
    windowMs: COMMENT_WINDOW_MS,
  });
  if (!userHit.ok || !ipHit.ok) {
    const retry = !userHit.ok ? userHit.retryAfterSec : ipHit.ok ? 60 : ipHit.retryAfterSec;
    return Response.json(
      { error: '시도가 너무 많아요. 잠시 후 다시 시도해 주세요.' },
      { status: 429, headers: { 'retry-after': String(retry) } },
    );
  }

  const post = await getAccessiblePost(postId, me.id);
  if (!post) {
    return Response.json({ error: '게시물을 찾을 수 없어요.' }, { status: 404 });
  }
  const gate = commentGate({
    viewerId: me.id,
    authorId: post.author_id,
    commentsDisabled: Boolean(post.comments_disabled),
    policy: post.comments_policy,
    viewerFollows: Boolean(post.viewer_follows),
  });
  if (!gate.canComment) {
    const message =
      gate.label === '팔로워만'
        ? '팔로워만 댓글을 달 수 있어요.'
        : '이 하루한장은 댓글이 꺼져 있어요.';
    return Response.json({ error: message }, { status: 403 });
  }

  let body: { text?: string };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: '잘못된 요청이에요.' }, { status: 400 });
  }
  const text = clampText(body.text ?? '', MAX_COMMENT_LEN);
  if (!text) {
    return Response.json({ error: '댓글을 입력해 주세요.' }, { status: 400 });
  }

  const id = newId('c');
  const createdAt = new Date().toISOString();
  await sql(
    `INSERT INTO comments (id, post_id, author_id, body, created_at) VALUES ($1, $2, $3, $4, $5)`,
    [id, postId, me.id, text, createdAt],
  );
  const name = (me.displayName || me.username || '').trim() || '누군가';
  const snippet = text.length > 40 ? `${text.slice(0, 40)}…` : text;
  await notifyUser({
    userId: post.author_id,
    type: 'comment',
    actorId: me.id,
    postId: post.id,
    text: `${name}님이 댓글을 남겼어요. ${snippet}`,
  });

  return Response.json(
    {
      comment: {
        id,
        postId,
        authorId: me.id,
        text,
        createdAt,
        author: {
          id: me.id,
          username: me.username,
          displayName: me.displayName || me.username,
          nickname: me.displayName || me.username,
          avatarUri: avatarUrl(me.id, me.avatarMediaId),
        },
      },
    },
    { status: 201, headers: { 'cache-control': 'private, no-store' } },
  );
}

/** Edit own comment only. */
export async function PATCH(request: Request, ctx: Ctx) {
  const me = await requireUser();
  if (me instanceof Response) return me;
  const blocked = await assertCanEngage(me.id);
  if (blocked) return blocked;
  const { id: postId } = await ctx.params;

  const post = await getAccessiblePost(postId, me.id);
  if (!post) {
    return Response.json({ error: '게시물을 찾을 수 없어요.' }, { status: 404 });
  }

  let body: { commentId?: string; text?: string };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: '잘못된 요청이에요.' }, { status: 400 });
  }
  const commentId = String(body.commentId ?? '').trim();
  const text = clampText(body.text ?? '', MAX_COMMENT_LEN);
  if (!commentId || !text) {
    return Response.json({ error: '댓글을 입력해 주세요.' }, { status: 400 });
  }

  const updated = await sql<{ id: string; body: string; created_at: string }>(
    `UPDATE comments SET body = $1
     WHERE id = $2 AND post_id = $3 AND author_id = $4
     RETURNING id, body, created_at::text`,
    [text, commentId, postId, me.id],
  );
  if (!updated[0]) {
    return Response.json({ error: '본인 댓글만 수정할 수 있어요.' }, { status: 403 });
  }

  return Response.json(
    {
      comment: {
        id: updated[0].id,
        postId,
        authorId: me.id,
        text: updated[0].body,
        createdAt: updated[0].created_at,
        author: {
          id: me.id,
          username: me.username,
          displayName: me.displayName || me.username,
          nickname: me.displayName || me.username,
          avatarUri: avatarUrl(me.id, me.avatarMediaId),
        },
      },
    },
    { headers: { 'cache-control': 'private, no-store' } },
  );
}

/** Delete own comment only. */
export async function DELETE(request: Request, ctx: Ctx) {
  const me = await requireUser();
  if (me instanceof Response) return me;
  const blocked = await assertCanEngage(me.id);
  if (blocked) return blocked;
  const { id: postId } = await ctx.params;

  const post = await getAccessiblePost(postId, me.id);
  if (!post) {
    return Response.json({ error: '게시물을 찾을 수 없어요.' }, { status: 404 });
  }

  const url = new URL(request.url);
  const commentId = url.searchParams.get('commentId')?.trim() ?? '';
  if (!commentId) {
    return Response.json({ error: '댓글을 지정해 주세요.' }, { status: 400 });
  }

  const deleted = await sql<{ id: string }>(
    `DELETE FROM comments
     WHERE id = $1 AND post_id = $2 AND author_id = $3
     RETURNING id`,
    [commentId, postId, me.id],
  );
  if (!deleted[0]) {
    return Response.json({ error: '본인 댓글만 삭제할 수 있어요.' }, { status: 403 });
  }

  return Response.json({ ok: true }, { headers: { 'cache-control': 'private, no-store' } });
}
