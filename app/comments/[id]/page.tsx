'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { FormEvent, useCallback, useEffect, useState } from 'react';

import { useAuth } from '@/components/web/AuthProvider';
import { CycleLoader, PageLoader } from '@/components/web/CycleLoader';
import { ProfileAvatar } from '@/components/web/ProfileAvatar';
import { apiGet, apiPostJson } from '@/lib/client/api';
import { invalidateAppData } from '@/lib/client/queryCache';
import { displayHandle } from '@/lib/client/nickname';

type CommentRow = {
  id: string;
  text: string;
  createdAt: string;
  authorId: string;
  author: { id?: string; username: string; displayName: string; nickname?: string; avatarUri?: string | null };
};

export default function CommentsPage() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const postId = params.id;
  const [comments, setComments] = useState<CommentRow[]>([]);
  const [canComment, setCanComment] = useState(true);
  const [gateLabel, setGateLabel] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);

  const load = useCallback(async () => {
    const data = await apiGet<{
      comments: CommentRow[];
      canComment?: boolean;
      commentGateLabel?: string | null;
    }>(`/api/posts/${postId}/comments`);
    setComments(data.comments);
    setCanComment(data.canComment !== false);
    setGateLabel(data.commentGateLabel ?? null);
  }, [postId]);

  useEffect(() => {
    if (loading) return;
    if (!user) {
      router.replace('/login');
      return;
    }
    void load()
      .catch((err) => setError(err instanceof Error ? err.message : '실패'))
      .finally(() => setReady(true));
  }, [loading, user, router, load]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await apiPostJson(`/api/posts/${postId}/comments`, { text });
      setText('');
      invalidateAppData();
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : '댓글 실패');
    } finally {
      setBusy(false);
    }
  }

  async function blockAuthor(authorId: string) {
    if (!window.confirm('이 사람을 차단할까요? 서로의 하루한장이 보이지 않아요.')) return;
    try {
      await apiPostJson('/api/blocks', { userId: authorId });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : '차단에 실패했어요.');
    }
  }

  if (!loading && !user) {
    return <PageLoader />;
  }

  if (loading || !user || !ready) {
    return (
      <>
        <header className="topbar lg-bar">
          <h1>댓글</h1>
        </header>
        <CycleLoader size="compact" />
      </>
    );
  }

  return (
    <>
      <header className="topbar lg-bar">
        <Link href="/feed">← 뒤로</Link>
        <h1>댓글</h1>
        <span />
      </header>
      <div className="page">
        {comments.map((c) => (
          <p key={c.id} className="comment-row">
            <ProfileAvatar
              name={displayHandle(c.author)}
              uri={user && c.authorId === user.id ? user.avatarUri || c.author.avatarUri : c.author.avatarUri}
              size={32}
            />
            <span>
              <strong data-testid="comment-author-handle">{displayHandle(c.author)}</strong> {c.text}
            {user && c.authorId !== user.id ? (
              <button type="button" className="settings-inline-btn" onClick={() => void blockAuthor(c.authorId)}>
                차단
              </button>
            ) : null}
            </span>
          </p>
        ))}
        {error ? <p className="auth-error">{error}</p> : null}
        {canComment ? (
          <form onSubmit={onSubmit} style={{ marginTop: 16 }}>
            <input
              className="auth-input"
              placeholder="댓글 달기…"
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
            <button className="auth-btn" type="submit" disabled={busy || !text.trim()}>
              게시
            </button>
          </form>
        ) : (
          <p className="tagline" data-testid="comments-closed">
            {gateLabel === '팔로워만' ? '팔로워만 댓글을 달 수 있어요.' : '이 하루한장은 댓글이 꺼져 있어요.'}
          </p>
        )}
      </div>
    </>
  );
}
