import { newId } from '@/lib/server/crypto';
import { sql } from '@/lib/server/db';
import { getAccessiblePost } from '@/lib/server/postAccess';
import { requireUser } from '@/lib/server/session';
import { clampText, MAX_COMMENT_LEN } from '@/lib/server/validation';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_request: Request, ctx: Ctx) {
  const me = await requireUser();
  if (me instanceof Response) return me;
  const { id: postId } = await ctx.params;

  const post = await getAccessiblePost(postId, me.id);
  if (!post) {
    return Response.json({ error: '게시물을 찾을 수 없어요.' }, { status: 404 });
  }

  const rows = await sql<{
    id: string;
    author_id: string;
    body: string;
    created_at: string;
    username: string;
    display_name: string;
  }>(
    `SELECT c.id, c.author_id, c.body, c.created_at::text, u.username, u.display_name
     FROM comments c
     JOIN users u ON u.id = c.author_id
     WHERE c.post_id = $1
     ORDER BY c.created_at ASC`,
    [postId],
  );

  return Response.json(
    {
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
        },
      })),
    },
    { headers: { 'cache-control': 'private, no-store' } },
  );
}

export async function POST(request: Request, ctx: Ctx) {
  const me = await requireUser();
  if (me instanceof Response) return me;
  const { id: postId } = await ctx.params;

  const post = await getAccessiblePost(postId, me.id);
  if (!post) {
    return Response.json({ error: '게시물을 찾을 수 없어요.' }, { status: 404 });
  }
  if (post.comments_disabled) {
    return Response.json({ error: '이 게시물은 댓글이 꺼져 있어요.' }, { status: 403 });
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
