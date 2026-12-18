import { notBlockedSql } from '@/lib/server/accountSettings';
import { sql } from '@/lib/server/db';
import { formatKstDateTime, formatKstDayHeader } from '@/lib/server/kst';
import { getAccessiblePost } from '@/lib/server/postAccess';
import { requireUser } from '@/lib/server/session';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const VISIBLE = `(u.is_private = FALSE OR p.author_id = $1)
  AND (p.confirmed_at IS NOT NULL OR p.author_id = $1)
  AND ${notBlockedSql('$1', 'u.id')}`;

export async function GET() {
  const me = await requireUser();
  if (me instanceof Response) return me;
  const rows = await sql<{
    id: string;
    author_id: string;
    day_key: string;
    media_id: string;
    content_type: string;
    caption: string;
    created_at: string;
    username: string;
    display_name: string;
  }>(
    `SELECT p.id, p.author_id, p.day_key, p.media_id, m.content_type, p.caption,
            p.created_at::text, u.username, u.display_name
     FROM saved_posts s
     JOIN posts p ON p.id = s.post_id
     JOIN media m ON m.id = p.media_id
     JOIN users u ON u.id = p.author_id
     WHERE s.user_id = $1 AND ${VISIBLE}
     ORDER BY s.created_at DESC
     LIMIT 60`,
    [me.id],
  );
  return Response.json(
    {
      posts: rows.map((p) => {
        const nickname = (p.display_name || p.username || '').trim() || p.username;
        return {
          id: p.id,
          authorId: p.author_id,
          dayKey: p.day_key,
          dayLabel: formatKstDayHeader(p.day_key),
          imageUri: `/api/media/${p.media_id}`,
          contentType: p.content_type,
          caption: p.caption,
          createdAt: p.created_at,
          createdAtLabel: formatKstDateTime(p.created_at),
          author: {
            id: p.author_id,
            username: p.username,
            displayName: nickname,
            nickname,
          },
        };
      }),
    },
    { headers: { 'cache-control': 'private, no-store' } },
  );
}

export async function POST(request: Request) {
  const me = await requireUser();
  if (me instanceof Response) return me;
  let body: { postId?: string };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: '잘못된 요청이에요.' }, { status: 400 });
  }
  const postId = (body.postId ?? '').trim();
  if (!postId) return Response.json({ error: '저장할 하루한장을 지정해 주세요.' }, { status: 400 });
  const post = await getAccessiblePost(postId, me.id);
  if (!post || !post.confirmed_at) {
    return Response.json({ error: '저장할 수 없는 하루한장이에요.' }, { status: 404 });
  }
  await sql(
    `INSERT INTO saved_posts (user_id, post_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
    [me.id, postId],
  );
  return Response.json({ ok: true, saved: true }, { headers: { 'cache-control': 'private, no-store' } });
}

export async function DELETE(request: Request) {
  const me = await requireUser();
  if (me instanceof Response) return me;
  const postId = new URL(request.url).searchParams.get('postId')?.trim() ?? '';
  if (!postId) return Response.json({ error: '저장을 해제할 하루한장을 지정해 주세요.' }, { status: 400 });
  await sql(`DELETE FROM saved_posts WHERE user_id = $1 AND post_id = $2`, [me.id, postId]);
  return Response.json({ ok: true, saved: false }, { headers: { 'cache-control': 'private, no-store' } });
}
