'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';

import { useAuth } from '@/components/web/AuthProvider';
import { BrandWordmark } from '@/components/web/BrandWordmark';
import { EmptyState } from '@/components/web/EmptyState';
import { AppNav } from '@/components/web/IgShell';
import { PostMedia } from '@/components/web/PostMedia';
import { StoriesTray, type StoryItem } from '@/components/web/StoriesTray';
import { apiGet, apiPostJson, type ApiPost } from '@/lib/client/api';
import { displayHandle } from '@/lib/client/nickname';
import { formatKstDateTime } from '@/lib/client/time';

export default function FeedPage() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const [posts, setPosts] = useState<ApiPost[]>([]);
  const [stories, setStories] = useState<StoryItem[]>([]);
  const [error, setError] = useState('');
  const [showUploadBar, setShowUploadBar] = useState(false);
  const [ready, setReady] = useState(false);

  const load = useCallback(async () => {
    try {
      const [feedData, storiesData] = await Promise.all([
        apiGet<{ posts: ApiPost[] }>('/api/feed'),
        apiGet<{ stories: StoryItem[] }>('/api/stories'),
      ]);
      setPosts(feedData.posts);
      setStories(storiesData.stories || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : '피드를 불러오지 못했어요.');
    } finally {
      setReady(true);
    }
  }, []);

  useEffect(() => {
    if (loading) return;
    if (!user) {
      router.replace('/login');
      return;
    }
    void load();
  }, [loading, user, router, load]);

  useEffect(() => {
    try {
      if (sessionStorage.getItem('haru.upload.feedProgress') === '1') {
        sessionStorage.removeItem('haru.upload.feedProgress');
        setShowUploadBar(true);
        const t = window.setTimeout(() => setShowUploadBar(false), 1200);
        return () => window.clearTimeout(t);
      }
    } catch {
      /* ignore */
    }
  }, []);

  async function toggleLike(postId: string) {
    try {
      const data = await apiPostJson<{ likedByMe: boolean; likeCount?: number }>(
        `/api/posts/${postId}/like`,
        {},
      );
      setPosts((prev) =>
        prev.map((p) => {
          if (p.id !== postId) return p;
          const next: ApiPost = { ...p, likedByMe: data.likedByMe };
          if (typeof data.likeCount === 'number') next.likeCount = data.likeCount;
          else delete next.likeCount;
          return next;
        }),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : '좋아요 실패');
    }
  }

  if (loading || !user) {
    return (
      <div className="auth-root">
        <p className="tagline">불러오는 중…</p>
      </div>
    );
  }

  return (
    <>
      <header className="topbar">
        <BrandWordmark className="topbar-brand" />
        <Link href="/settings" style={{ fontSize: 13, color: 'var(--muted)' }}>
          설정
        </Link>
      </header>
      {showUploadBar ? (
        <div className="feed-upload-progress" data-testid="feed-upload-progress" aria-hidden>
          <span />
        </div>
      ) : null}
      {error ? (
        <p className="auth-error" style={{ padding: 14 }}>
          {error}
        </p>
      ) : null}
      <div className="feed">
        {ready ? <StoriesTray stories={stories} /> : null}
        {!ready ? (
          <p className="tagline" style={{ padding: 24 }}>
            불러오는 중…
          </p>
        ) : posts.length === 0 ? (
          <EmptyState
            testId="feed-empty-state"
            title="오늘의 한 장을 올려 보세요"
            subtext="하루에 한 장, 오늘을 기록해요"
            secondaryHref="/explore"
            secondaryLabel="탐색 둘러보기"
          />
        ) : (
          posts.map((p) => (
            <article key={p.id} className="post-card">
              <div className="post-head" style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                <span data-testid="feed-author-handle">
                  {displayHandle(p.author) || p.authorId}
                </span>
                <time
                  dateTime={p.createdAt}
                  style={{ fontWeight: 400, color: 'var(--muted)', fontSize: 12 }}
                >
                  {p.createdAtLabel || formatKstDateTime(p.createdAt)}
                </time>
              </div>
              <PostMedia src={p.imageUri} contentType={p.contentType} />
              <div className="post-actions" data-testid="feed-post-actions">
                <button type="button" onClick={() => void toggleLike(p.id)}>
                  {p.likedByMe ? '♥ 좋아요 취소' : '♡ 좋아요'}
                  {typeof p.likeCount === 'number' ? ` · ${p.likeCount}` : ''}
                </button>
                {p.commentsDisabled ? (
                  <span className="post-actions-muted">댓글 꺼짐</span>
                ) : (
                  <Link href={`/comments/${p.id}`} className="post-actions-link">
                    댓글 {p.commentCount ?? 0}
                  </Link>
                )}
              </div>
              <div className="post-meta">
                <div className="caption">
                  <strong data-testid="feed-caption-handle">{displayHandle(p.author)}</strong>{' '}
                  {p.caption}
                </div>
                {p.confirmed ? (
                  <div style={{ marginTop: 4, color: 'var(--muted)', fontSize: 12 }}>확정됨</div>
                ) : null}
              </div>
            </article>
          ))
        )}
      </div>
      <AppNav active="feed" />
    </>
  );
}
