'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';

import { useAuth } from '@/components/web/AuthProvider';
import { EmptyState } from '@/components/web/EmptyState';
import { BrandWordmark } from '@/components/web/BrandWordmark';
import { AppNav } from '@/components/web/IgShell';
import { PostMedia } from '@/components/web/PostMedia';
import { ProfileAvatar } from '@/components/web/ProfileAvatar';
import { apiGet, type ApiPost, type ApiUser } from '@/lib/client/api';
import { displayHandle } from '@/lib/client/nickname';

type ProfilePost = ApiPost & { dayLabel?: string };

function formatCount(n: number): string {
  if (!Number.isFinite(n) || n < 0) return '0';
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (n >= 10_000) return `${Math.floor(n / 1000)}K`;
  return String(n);
}

export default function ProfilePage() {
  const { user, loading, logout } = useAuth();
  const router = useRouter();
  const [profile, setProfile] = useState<ApiUser | null>(null);
  const [posts, setPosts] = useState<ProfilePost[]>([]);
  const [hasToday, setHasToday] = useState(false);
  const [totalCount, setTotalCount] = useState(0);
  const [followerCount, setFollowerCount] = useState(0);
  const [followingCount, setFollowingCount] = useState(0);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const [shareNote, setShareNote] = useState('');
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const loadPage = useCallback(async (cursor: string | null, replace: boolean) => {
    const qs = new URLSearchParams({ limit: '18' });
    if (cursor) qs.set('cursor', cursor);
    const data = await apiGet<{
      user: ApiUser;
      posts: ProfilePost[];
      hasTodayPost: boolean;
      totalCount: number;
      followerCount?: number;
      followingCount?: number;
      nextCursor: string | null;
    }>(`/api/profile?${qs.toString()}`);
    setProfile(data.user);
    setHasToday(data.hasTodayPost);
    setTotalCount(data.totalCount);
    setFollowerCount(Number(data.followerCount ?? 0));
    setFollowingCount(Number(data.followingCount ?? 0));
    setNextCursor(data.nextCursor);
    setPosts((prev) => (replace ? data.posts : [...prev, ...data.posts]));
  }, []);

  useEffect(() => {
    if (loading) return;
    if (!user) {
      router.replace('/login');
      return;
    }
    void loadPage(null, true).catch((err) =>
      setError(err instanceof Error ? err.message : '프로필을 불러오지 못했어요.'),
    );
  }, [loading, user, router, loadPage]);

  useEffect(() => {
    const node = sentinelRef.current;
    if (!node || !nextCursor) return;
    const obs = new IntersectionObserver(
      (entries) => {
        if (!entries[0]?.isIntersecting || loadingMore || !nextCursor) return;
        setLoadingMore(true);
        void loadPage(nextCursor, false)
          .catch((err) => setError(err instanceof Error ? err.message : '더 불러오지 못했어요.'))
          .finally(() => setLoadingMore(false));
      },
      { rootMargin: '200px' },
    );
    obs.observe(node);
    return () => obs.disconnect();
  }, [nextCursor, loadingMore, loadPage]);

  useEffect(() => {
    if (!menuOpen) return;
    function onDoc(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    }
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, [menuOpen]);

  async function onLogout() {
    setMenuOpen(false);
    await logout();
    router.replace('/login');
  }

  async function onShare() {
    setShareNote('');
    const handle = displayHandle(profile) || profile?.username || '';
    const url = typeof window !== 'undefined' ? `${window.location.origin}/profile` : '/profile';
    const text = handle ? `@${handle}` : 'One Day One Shot';
    try {
      if (typeof navigator !== 'undefined' && navigator.share) {
        await navigator.share({ title: text, text, url });
        return;
      }
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
        setShareNote('프로필 링크를 복사했어요.');
        return;
      }
      setShareNote(url);
    } catch {
      /* user cancelled share */
    }
  }

  if (loading || !user || !profile) {
    return (
      <div className="auth-root">
        <p className="tagline">불러오는 중…</p>
      </div>
    );
  }

  const handle = displayHandle(profile) || profile.username;

  return (
    <>
      <header className="topbar profile-topbar lg-bar" data-testid="profile-topbar">
        <Link href="/create" className="profile-topbar-icon lg-control" aria-label="업로드" data-testid="profile-upload">
          +
        </Link>
        <h1 className="profile-topbar-username" data-testid="profile-username">
          {handle}
        </h1>
        <div className="profile-menu-wrap" ref={menuRef}>
          <button
            type="button"
            className="profile-topbar-icon lg-control"
            aria-label="메뉴"
            aria-expanded={menuOpen}
            data-testid="profile-menu"
            onClick={() => setMenuOpen((v) => !v)}
          >
            ≡
          </button>
          {menuOpen ? (
            <div className="profile-menu-panel lg lg-menu" role="menu" data-testid="profile-menu-panel">
              <Link href="/settings" role="menuitem" onClick={() => setMenuOpen(false)}>
                설정
              </Link>
              <button type="button" role="menuitem" onClick={() => void onLogout()}>
                로그아웃
              </button>
            </div>
          ) : null}
        </div>
      </header>

      <div className="page profile-page">
        <div className="profile-header-row" data-testid="profile-header">
          <div className={`profile-avatar-wrap${hasToday ? ' has-today' : ''}`}>
            <ProfileAvatar
              name={handle}
              uri={user.id === profile.id ? user.avatarUri : profile.avatarUri}
              size={86}
            />
          </div>
          <div className="profile-stats" data-testid="profile-stats">
            <div className="profile-stat">
              <strong data-testid="stat-posts">{formatCount(totalCount)}</strong>
              <span>게시물</span>
            </div>
            <div className="profile-stat">
              <strong data-testid="stat-followers">{formatCount(followerCount)}</strong>
              <span>팔로워</span>
            </div>
            <div className="profile-stat">
              <strong data-testid="stat-following">{formatCount(followingCount)}</strong>
              <span>팔로잉</span>
            </div>
          </div>
        </div>

        <div className="profile-bio-block">
          <p className="profile-handle" data-testid="profile-handle">
            @{handle}
          </p>
          <p className="profile-bio" data-testid="profile-bio">
            {profile.bio || '소개가 없어요.'}
          </p>
        </div>

        <button
          type="button"
          className="memories-card lg lg-card"
          data-testid="lookback-entry"
          onClick={() => router.push('/lookback')}
        >
          <BrandWordmark as="span" className="memories-wordmark">
            Memories
          </BrandWordmark>
        </button>

        <div className="profile-actions">
          <Link
            href="/settings?panel=account&from=profile"
            className="profile-action-btn lg-card"
            data-testid="profile-edit"
            onClick={() => {
              try {
                sessionStorage.setItem('haru.settingsReturn', '/profile');
              } catch {
                /* ignore */
              }
            }}
          >
            프로필 편집
          </Link>
          <button
            type="button"
            className="profile-action-btn lg-card"
            data-testid="profile-share"
            onClick={() => void onShare()}
          >
            프로필 공유
          </button>
        </div>
        {shareNote ? (
          <p className="tagline lg-toast" data-testid="share-note">
            {shareNote}
          </p>
        ) : null}

        {error ? <p className="auth-error">{error}</p> : null}

        {posts.length === 0 && !error ? (
          <EmptyState
            testId="profile-empty-state"
            title="아직 올린 사진이 없어요"
            subtext="하루에 한 장, 오늘을 기록해요"
            secondaryHref="/explore"
            secondaryLabel="탐색 둘러보기"
          />
        ) : (
          <>
            <div className="grid profile-grid" data-testid="profile-grid">
              {posts.map((p) => (
                <Link
                  key={p.id}
                  href={`/comments/${p.id}`}
                  className="profile-grid-tile"
                  aria-label={p.dayLabel || p.dayKey}
                  data-confirmed={p.confirmed ? '1' : '0'}
                >
                  <PostMedia
                    src={p.imageUri}
                    contentType={p.contentType}
                    className="profile-grid-media"
                  />
                  {p.confirmed ? (
                    <span className="profile-grid-lock lg-scrim" aria-hidden data-testid="profile-grid-lock">
                      🔒
                    </span>
                  ) : null}
                </Link>
              ))}
            </div>

            <div ref={sentinelRef} style={{ height: 24 }} />
            {loadingMore ? (
              <p className="tagline">더 불러오는 중…</p>
            ) : nextCursor ? null : posts.length > 0 ? (
              <p className="tagline">끝이에요.</p>
            ) : null}
          </>
        )}
      </div>
      <AppNav active="profile" />
    </>
  );
}
