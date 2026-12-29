'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';

import { useAuth } from '@/components/web/AuthProvider';
import { BrandWordmark } from '@/components/web/BrandWordmark';
import { PageLoader } from '@/components/web/CycleLoader';
import { ProfileArchive } from '@/components/web/ProfileArchive';
import { ProfileAvatar } from '@/components/web/ProfileAvatar';
import { apiGet, type ApiUser } from '@/lib/client/api';
import { readCache, writeCache } from '@/lib/client/queryCache';
import { displayHandle } from '@/lib/client/nickname';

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
  const [hasToday, setHasToday] = useState(false);
  const [streakDays, setStreakDays] = useState(0);
  const [yearCount, setYearCount] = useState(0);
  const [totalCount, setTotalCount] = useState(0);
  const [followerCount, setFollowerCount] = useState(0);
  const [followingCount, setFollowingCount] = useState(0);
  const [todayDayKey, setTodayDayKey] = useState('');
  const [error, setError] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const [shareNote, setShareNote] = useState('');
  const menuRef = useRef<HTMLDivElement | null>(null);

  const loadPage = useCallback(async () => {
    const cached = readCache<{
      user: ApiUser;
      hasTodayPost: boolean;
      todayDayKey?: string;
      totalCount: number;
      streakDays?: number;
      yearCount?: number;
      followerCount?: number;
      followingCount?: number;
    }>('profile');
    if (cached) {
      setProfile(cached.user);
      setHasToday(cached.hasTodayPost);
      setTodayDayKey(cached.todayDayKey || '');
      setTotalCount(cached.totalCount);
      setStreakDays(Number(cached.streakDays ?? 0));
      setYearCount(Number(cached.yearCount ?? 0));
      setFollowerCount(Number(cached.followerCount ?? 0));
      setFollowingCount(Number(cached.followingCount ?? 0));
    }
    const data = await apiGet<{
      user: ApiUser;
      hasTodayPost: boolean;
      todayDayKey?: string;
      totalCount: number;
      streakDays?: number;
      yearCount?: number;
      followerCount?: number;
      followingCount?: number;
    }>('/api/profile');
    setProfile(data.user);
    setHasToday(data.hasTodayPost);
    setTodayDayKey(data.todayDayKey || '');
    setTotalCount(data.totalCount);
    setStreakDays(Number(data.streakDays ?? 0));
    setYearCount(Number(data.yearCount ?? 0));
    setFollowerCount(Number(data.followerCount ?? 0));
    setFollowingCount(Number(data.followingCount ?? 0));
    writeCache('profile', data);
  }, []);

  useEffect(() => {
    if (loading) return;
    if (!user) {
      router.replace('/login');
      return;
    }
    void loadPage().catch((err) =>
      setError(err instanceof Error ? err.message : '프로필을 불러오지 못했어요.'),
    );
  }, [loading, user, router, loadPage]);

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

  if (!loading && !user) {
    return <PageLoader />;
  }

  if (loading || !user) {
    return (
      <>
        <header className="topbar profile-topbar lg-bar">
          <h1 className="profile-topbar-username">프로필</h1>
        </header>
        <div className="page profile-page">
          <ProfileArchive loaderSize="page" />
        </div>
      </>
    );
  }

  const handle = displayHandle(profile) || profile?.username || user.username;

  if (!profile) {
    return (
      <>
        <header className="topbar profile-topbar lg-bar">
          <h1 className="profile-topbar-username">{user.username}</h1>
        </header>
        <div className="page profile-page">
          <ProfileArchive loaderSize="page" />
        </div>
      </>
    );
  }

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
              <strong data-testid="stat-streak">{formatCount(streakDays)}</strong>
              <span>연속</span>
            </div>
            <div className="profile-stat">
              <strong data-testid="stat-year">{formatCount(yearCount)}</strong>
              <span>올해</span>
            </div>
            <div className="profile-stat">
              <strong data-testid="stat-posts">{formatCount(totalCount)}</strong>
              <span>기록</span>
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
          <p className="profile-follow-quiet" data-testid="profile-follow-quiet">
            팔로워 {formatCount(followerCount)} · 팔로잉 {formatCount(followingCount)}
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

        <ProfileArchive todayDayKey={todayDayKey} />
      </div>
    </>
  );
}
