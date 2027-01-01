'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';

import { useAuth } from '@/components/web/AuthProvider';
import { BrandWordmark } from '@/components/web/BrandWordmark';
import { CycleLoader, PageLoader } from '@/components/web/CycleLoader';
import { EmptyState } from '@/components/web/EmptyState';
import { PostMedia } from '@/components/web/PostMedia';
import { ProfileAvatar } from '@/components/web/ProfileAvatar';
import { StoriesTray, type StoryItem } from '@/components/web/StoriesTray';
import { apiDelete, apiGet, apiPostJson, type ApiPost } from '@/lib/client/api';
import { invalidateAppData, readCache, writeCache } from '@/lib/client/queryCache';
import { displayHandle } from '@/lib/client/nickname';
import { formatKstDateTime } from '@/lib/client/time';

type FeedPayload = {
  posts: ApiPost[];
  viewerConfirmed?: boolean;
  hasOwnTodayPost?: boolean;
  locked?: boolean;
};

export default function FeedPage() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const [posts, setPosts] = useState<ApiPost[]>([]);
  const [stories, setStories] = useState<StoryItem[]>([]);
  const [viewerConfirmed, setViewerConfirmed] = useState(false);
  const [hasOwnTodayPost, setHasOwnTodayPost] = useState(false);
  const [error, setError] = useState('');
  const [showUploadBar, setShowUploadBar] = useState(false);
  const [ready, setReady] = useState(false);

  const load = useCallback(async () => {
    const cachedFeed = readCache<FeedPayload>('feed');
    const cachedStories = readCache<StoryItem[]>('stories');
    if (cachedFeed) {
      setPosts(cachedFeed.posts);
      setViewerConfirmed(Boolean(cachedFeed.viewerConfirmed));
      setHasOwnTodayPost(Boolean(cachedFeed.hasOwnTodayPost));
      if (cachedStories) setStories(cachedStories);
      setReady(true);
    }
    try {
      const [feedData, storiesData] = await Promise.all([
        apiGet<FeedPayload>('/api/feed'),
        apiGet<{ stories: StoryItem[] }>('/api/stories'),
      ]);
      writeCache('feed', feedData);
      writeCache('stories', storiesData.stories || []);
      setPosts(feedData.posts);
      setViewerConfirmed(Boolean(feedData.viewerConfirmed));
      setHasOwnTodayPost(Boolean(feedData.hasOwnTodayPost));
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

  async function toggleSave(post: ApiPost) {
    try {
      if (post.savedByMe) {
        await apiDelete(`/api/saved?postId=${encodeURIComponent(post.id)}`);
      } else {
        await apiPostJson('/api/saved', { postId: post.id });
      }
      setPosts((prev) =>
        prev.map((item) => (item.id === post.id ? { ...item, savedByMe: !post.savedByMe } : item)),
      );
      invalidateAppData();
    } catch (err) {
      setError(err instanceof Error ? err.message : '저장에 실패했어요.');
    }
  }

  async function blockAuthor(authorId: string) {
    if (!window.confirm('이 사람을 차단할까요? 서로의 하루한장이 보이지 않아요.')) return;
    try {
      await apiPostJson('/api/blocks', { userId: authorId });
      setPosts((prev) => prev.filter((item) => item.authorId !== authorId));
      invalidateAppData();
    } catch (err) {
      setError(err instanceof Error ? err.message : '차단에 실패했어요.');
    }
  }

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
      invalidateAppData();
    } catch (err) {
      setError(err instanceof Error ? err.message : '좋아요 실패');
    }
  }

  if (!loading && !user) {
    return <PageLoader />;
  }

  if (loading || !user) {
    return (
      <>
        <header className="topbar lg-bar">
          <BrandWordmark className="topbar-brand" />
        </header>
        <CycleLoader />
      </>
    );
  }

  const locked = !viewerConfirmed;
  const friendPosts = posts.filter((p) => p.authorId !== user.id);
  const ownPosts = posts.filter((p) => p.authorId === user.id);

  return (
    <>
      <header className="topbar lg-bar">
        <BrandWordmark className="topbar-brand" />
        <Link
          href="/settings"
          className="profile-topbar-icon lg-control"
          aria-label="메뉴"
          data-testid="feed-menu"
        >
          ≡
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
          <CycleLoader />
        ) : (
          <>
            {locked ? (
              <section className="today-lock lg lg-card" data-testid="feed-lock-gate">
                {hasOwnTodayPost ? <p className="today-lock-kicker">오늘의 한 장</p> : null}
                <h2 className="today-lock-title" data-testid="feed-lock-title">
                  {hasOwnTodayPost ? '확정하면 친구들의 오늘이 열려요' : '오늘의 하루를 기록해 보세요.'}
                </h2>
                <p className="today-lock-copy" data-testid="feed-lock-copy">
                  {hasOwnTodayPost
                    ? '내 하루를 잠가야 팔로잉의 오늘 사진이 보여요. 지난 기록은 프로필 달력에서 볼 수 있어요.'
                    : '내 하루를 기록해야 다른 사람의 기록을 볼 수 있어요.'}
                </p>
                <Link href="/create" className="auth-btn today-lock-cta" data-testid="feed-lock-cta">
                  {hasOwnTodayPost ? '오늘 사진 확정하기' : '오늘의 하루 기록하기'}
                </Link>
              </section>
            ) : null}

            {ownPosts.map((p, index) => (
              <FeedCard
                key={p.id}
                post={p}
                selfId={user.id}
                selfAvatar={user.avatarUri}
                priority={index === 0}
                onLike={toggleLike}
                onSave={toggleSave}
                onBlock={blockAuthor}
              />
            ))}

            {locked && friendPosts.length > 0 ? (
              <div className="today-lock-previews" data-testid="feed-locked-previews">
                {friendPosts.map((p) => (
                  <article key={p.id} className="post-card is-locked" data-testid="feed-locked-card">
                    <div className="post-head">
                      <span className="post-author">
                        <ProfileAvatar
                          name={displayHandle(p.author) || p.authorId}
                          uri={p.author?.avatarUri}
                          size={32}
                        />
                        <span>{displayHandle(p.author) || p.authorId}</span>
                      </span>
                    </div>
                    <div className="today-lock-blur" aria-hidden>
                      <div className="today-lock-blur-fill" />
                      <span>잠김</span>
                    </div>
                  </article>
                ))}
              </div>
            ) : null}

            {!locked
              ? friendPosts.map((p, index) => (
                  <FeedCard
                    key={p.id}
                    post={p}
                    selfId={user.id}
                    selfAvatar={user.avatarUri}
                    priority={ownPosts.length === 0 && index === 0}
                    onLike={toggleLike}
                    onSave={toggleSave}
                    onBlock={blockAuthor}
                  />
                ))
              : null}

            {!locked && posts.length === 0 ? (
              <EmptyState
                testId="feed-empty-state"
                title="오늘은 여기까지"
                subtext="팔로잉이 아직 오늘 한 장을 올리지 않았어요"
                secondaryHref="/explore"
                secondaryLabel="탐색 둘러보기"
              />
            ) : null}

            {!locked && posts.length > 0 ? (
              <section className="today-end lg lg-card" data-testid="feed-end-card">
                <BrandWordmark as="p" className="memories-wordmark">
                  Memories
                </BrandWordmark>
                <h2>오늘은 여기까지</h2>
                <p>내일 또 한 장으로 만나요. 지난 하루는 프로필 달력에 남아 있어요.</p>
                <Link href="/profile" className="auth-btn outline">
                  달력 보기
                </Link>
              </section>
            ) : null}
          </>
        )}
      </div>
    </>
  );
}

function FeedCard({
  post: p,
  selfId,
  selfAvatar,
  onLike,
  onSave,
  onBlock,
  priority = false,
}: {
  post: ApiPost;
  selfId: string;
  selfAvatar?: string | null;
  onLike: (id: string) => Promise<void>;
  onSave: (post: ApiPost) => Promise<void>;
  onBlock: (authorId: string) => Promise<void>;
  priority?: boolean;
}) {
  return (
    <article key={p.id} className="post-card">
      <div className="post-head" style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
        <Link href={p.authorId === selfId ? '/profile' : `/u/${p.authorId}`} className="post-author">
          <ProfileAvatar
            name={displayHandle(p.author) || p.authorId}
            uri={p.authorId === selfId ? selfAvatar || p.author?.avatarUri : p.author?.avatarUri}
            size={32}
          />
          <span data-testid="feed-author-handle">{displayHandle(p.author) || p.authorId}</span>
        </Link>
        <time dateTime={p.createdAt} style={{ fontWeight: 400, color: 'var(--muted)', fontSize: 12 }}>
          {p.createdAtLabel || formatKstDateTime(p.createdAt)}
        </time>
      </div>
      <PostMedia
        src={p.imageUri}
        contentType={p.contentType}
        widthHint={640}
        loading={priority ? 'eager' : 'lazy'}
        fetchPriority={priority ? 'high' : 'auto'}
      />
      <div className="post-actions" data-testid="feed-post-actions">
        <button type="button" onClick={() => void onLike(p.id)}>
          {p.likedByMe ? '♥ 좋아요 취소' : '♡ 좋아요'}
          {typeof p.likeCount === 'number' ? ` · ${p.likeCount}` : ''}
        </button>
        {p.canComment === false ? (
          <span className="post-actions-muted">{p.commentGateLabel || '댓글 꺼짐'}</span>
        ) : (
          <Link href={`/comments/${p.id}`} className="post-actions-link">
            댓글 {p.commentCount ?? 0}
          </Link>
        )}
        {p.confirmed ? (
          <button type="button" data-testid="feed-save" onClick={() => void onSave(p)}>
            {p.savedByMe ? '저장됨' : '저장'}
          </button>
        ) : null}
        {p.authorId !== selfId ? (
          <button type="button" data-testid="feed-block" onClick={() => void onBlock(p.authorId)}>
            차단
          </button>
        ) : null}
      </div>
      {p.caption.trim() ? (
        <div className="post-meta">
          <div className="caption">
            <strong data-testid="feed-caption-handle">{displayHandle(p.author)}</strong> {p.caption}
          </div>
        </div>
      ) : null}
    </article>
  );
}
