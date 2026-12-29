'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';

import { useAuth } from '@/components/web/AuthProvider';
import { PageLoader } from '@/components/web/CycleLoader';
import { AppNav } from '@/components/web/IgShell';
import { ProfileArchive } from '@/components/web/ProfileArchive';
import { ProfileAvatar } from '@/components/web/ProfileAvatar';
import { apiDelete, apiGet, apiPostJson } from '@/lib/client/api';
import { displayHandle } from '@/lib/client/nickname';

type PublicProfile = {
  user: {
    id: string;
    username: string;
    displayName: string;
    nickname?: string;
    bio: string;
    isPrivate: boolean;
    avatarUri: string | null;
  };
  isSelf: boolean;
  privateHidden: boolean;
  following: boolean;
  followerCount: number;
  followingCount: number;
  streakDays: number;
  yearCount: number;
  totalCount: number;
};

export default function UserProfilePage() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const userId = params.id;
  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const data = await apiGet<PublicProfile>(`/api/users/${encodeURIComponent(userId)}`);
    if (data.isSelf) {
      router.replace('/profile');
      return;
    }
    setProfile(data);
  }, [userId, router]);

  useEffect(() => {
    if (loading) return;
    if (!user) {
      router.replace('/login');
      return;
    }
    void load().catch((err) => setError(err instanceof Error ? err.message : '프로필을 불러오지 못했어요.'));
  }, [loading, user, router, load]);

  async function toggleFollow() {
    if (!profile) return;
    setBusy(true);
    setError('');
    try {
      if (profile.following) {
        await apiDelete(`/api/follows?userId=${encodeURIComponent(profile.user.id)}`);
      } else {
        await apiPostJson('/api/follows', { userId: profile.user.id });
      }
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : '팔로우에 실패했어요.');
    } finally {
      setBusy(false);
    }
  }

  if (error && !profile) {
    return (
      <div className="auth-root">
        <p className="tagline">{error}</p>
      </div>
    );
  }

  if (!loading && !user) {
    return <PageLoader />;
  }

  if (loading || !user || !profile) {
    return (
      <>
        <header className="topbar profile-topbar lg-bar">
          <h1 className="profile-topbar-username">프로필</h1>
        </header>
        <div className="page profile-page">
          <ProfileArchive userId={userId} loaderSize="page" />
        </div>
        <AppNav active="feed" />
      </>
    );
  }

  const handle = displayHandle(profile.user) || profile.user.username;

  return (
    <>
      <header className="topbar profile-topbar lg-bar">
        <Link href="/feed" className="profile-topbar-icon lg-control" aria-label="뒤로">
          ←
        </Link>
        <h1 className="profile-topbar-username">{handle}</h1>
        <span className="profile-topbar-icon" />
      </header>
      <div className="page profile-page">
        <div className="profile-header-row">
          <ProfileAvatar name={handle} uri={profile.user.avatarUri} size={86} />
          <div className="profile-stats" data-testid="profile-stats">
            <div className="profile-stat">
              <strong data-testid="stat-streak">{profile.streakDays}</strong>
              <span>연속</span>
            </div>
            <div className="profile-stat">
              <strong data-testid="stat-year">{profile.yearCount}</strong>
              <span>올해</span>
            </div>
            <div className="profile-stat">
              <strong data-testid="stat-posts">{profile.totalCount}</strong>
              <span>기록</span>
            </div>
          </div>
        </div>
        <div className="profile-bio-block">
          <p className="profile-handle">@{handle}</p>
          <p className="profile-bio">{profile.privateHidden ? '비공개 계정이에요.' : profile.user.bio || '소개가 없어요.'}</p>
          <p className="profile-follow-quiet">
            팔로워 {profile.followerCount} · 팔로잉 {profile.followingCount}
          </p>
        </div>
        <div className="profile-actions">
          <button
            type="button"
            className="profile-action-btn lg-card"
            data-testid="user-follow"
            disabled={busy}
            onClick={() => void toggleFollow()}
          >
            {profile.following ? '팔로잉' : '팔로우'}
          </button>
        </div>
        {error ? <p className="auth-error">{error}</p> : null}
        <ProfileArchive userId={profile.user.id} />
      </div>
      <AppNav active="feed" />
    </>
  );
}
