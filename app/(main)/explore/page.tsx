'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';

import { useAuth } from '@/components/web/AuthProvider';
import { CycleLoader, PageLoader } from '@/components/web/CycleLoader';
import { EmptyState } from '@/components/web/EmptyState';
import { PostMedia } from '@/components/web/PostMedia';
import { apiGet, type ApiPost } from '@/lib/client/api';
import { readCache, writeCache } from '@/lib/client/queryCache';

/** Explore shows the public feed as a grid for MVP. */
export default function ExplorePage() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const [posts, setPosts] = useState<ApiPost[]>([]);
  const [error, setError] = useState('');
  const [ready, setReady] = useState(false);

  const load = useCallback(async () => {
    const cached = readCache<ApiPost[]>('explore');
    if (cached) {
      setPosts(cached);
      setReady(true);
    }
    try {
      const data = await apiGet<{ posts: ApiPost[] }>('/api/explore');
      writeCache('explore', data.posts);
      setPosts(data.posts);
    } catch (err) {
      setError(err instanceof Error ? err.message : '탐색을 불러오지 못했어요.');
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

  if (!loading && !user) {
    return <PageLoader />;
  }

  if (loading || !user) {
    return (
      <>
        <header className="topbar lg-bar">
          <h1>탐색</h1>
        </header>
        <CycleLoader />
      </>
    );
  }

  return (
    <>
      <header className="topbar lg-bar">
        <h1>탐색</h1>
      </header>
      {error ? (
        <p className="auth-error" style={{ padding: 14 }}>
          {error}
        </p>
      ) : null}
      {!ready ? (
        <CycleLoader />
      ) : posts.length === 0 ? (
        <EmptyState
          testId="explore-empty-state"
          title="아직 볼 게시물이 없어요"
          subtext="오늘의 한 장을 올리면 탐색에도 보여요"
          secondaryHref="/feed"
          secondaryLabel="홈으로 돌아가기"
        />
      ) : (
        <div className="page">
          <div className="grid" data-testid="explore-grid">
            {posts.map((p, index) => (
              <Link key={p.id} href={`/comments/${p.id}`} aria-label={`${p.author?.username ?? '게시물'} 보기`}>
                <PostMedia
                  src={p.imageUri}
                  contentType={p.contentType}
                  className="post-img"
                  widthHint={256}
                  loading={index < 6 ? 'eager' : 'lazy'}
                  fetchPriority={index < 2 ? 'high' : 'auto'}
                />
              </Link>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
