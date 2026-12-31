'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';

import { useAuth } from '@/components/web/AuthProvider';
import { PageLoader } from '@/components/web/CycleLoader';
import { ProfileAvatar } from '@/components/web/ProfileAvatar';
import { useTheme } from '@/components/web/ThemeProvider';
import {
  apiDelete,
  apiGet,
  apiPatchJson,
  apiPostForm,
  apiPostJson,
  type ApiUser,
  type CommentsPolicy,
} from '@/lib/client/api';
import { withMediaWidth } from '@/lib/client/mediaUrl';
import { displayHandle } from '@/lib/client/nickname';
import { invalidateAppData } from '@/lib/client/queryCache';
import { useMediaPrefs, writeMediaPrefs, type MediaPrefs } from '@/lib/client/mediaPrefs';
import { APP_VERSION, PRIVACY_SECTIONS, TERMS_SECTIONS } from '@/lib/client/settingsCopy';

import { SettingsBackIcon, SettingsIcon, SettingsSearchIcon, type IconName } from './icons';

type Panel =
  | 'account'
  | 'notifications'
  | 'saved'
  | 'privacy'
  | 'blocked'
  | 'comments'
  | 'likes'
  | 'media'
  | 'privacy-policy'
  | 'terms'
  | 'about';

const PANEL_TITLE: Record<Panel, string> = {
  account: '계정 정보',
  notifications: '알림',
  saved: '저장됨',
  privacy: '공개 범위',
  blocked: '차단됨',
  comments: '댓글',
  likes: '좋아요 수',
  media: '미디어',
  'privacy-policy': '개인정보 보호',
  terms: '이용약관',
  about: '앱 정보',
};

const HOURS = [9, 12, 18, 20, 21, 22];

type Counts = { unreadCount: number; savedCount: number; blockedCount: number };
type SettingsPayload = Counts & { user: ApiUser };

type Person = {
  id: string;
  username: string;
  displayName: string;
  nickname?: string;
  blockedByMe?: boolean;
};

type Note = {
  id: string;
  type: 'like' | 'comment' | 'follow' | 'reminder';
  postId: string | null;
  text: string;
  read: boolean;
  createdAtLabel: string;
};

type SavedPost = {
  id: string;
  caption: string;
  dayLabel?: string;
  imageUri: string;
  author?: { username: string; displayName: string; nickname?: string };
};

function providerLabel(provider?: string) {
  if (provider === 'google') return 'Google';
  if (provider === 'apple') return 'Apple';
  return '이메일';
}

function commentsLabel(policy?: CommentsPolicy) {
  if (policy === 'followers') return '팔로워만';
  if (policy === 'off') return '끄기';
  return '모두';
}

const AVATAR_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);

async function prepareAvatarFile(file: File): Promise<File> {
  if (!AVATAR_TYPES.has(file.type)) {
    throw new Error('JPEG, PNG, WebP, GIF 사진만 올릴 수 있어요.');
  }
  if (file.size > 12 * 1024 * 1024) {
    throw new Error('사진이 너무 커요. 12MB 이하로 골라 주세요.');
  }
  if (file.type === 'image/gif') {
    if (file.size > 4 * 1024 * 1024) throw new Error('GIF는 4MB 이하만 올릴 수 있어요.');
    return file;
  }
  try {
    const bitmap = await createImageBitmap(file);
    const maxEdge = 256;
    const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      bitmap.close();
      return file;
    }
    ctx.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.86));
    if (!blob) return file;
    return new File([blob], 'avatar.jpg', { type: 'image/jpeg' });
  } catch {
    return file;
  }
}

function hourLabel(hour: number) {
  if (hour === 0 || hour === 24) return '오전 12시';
  if (hour < 12) return `오전 ${hour}시`;
  if (hour === 12) return '낮 12시';
  return `오후 ${hour - 12}시`;
}

function noteHref(note: Note) {
  if (note.type === 'reminder') return '/create';
  if (note.postId && (note.type === 'like' || note.type === 'comment')) return `/comments/${note.postId}`;
  return null;
}

export function SettingsScreen() {
  const { user, loading, logout, refresh, setUser, verificationRequired } = useAuth();
  const { theme, setTheme } = useTheme();
  const router = useRouter();
  const params = useSearchParams();
  const initialPanel = params.get('panel');
  const fromProfile = params.get('from') === 'profile';
  const [panel, setPanel] = useState<Panel | null>(
    initialPanel && initialPanel in PANEL_TITLE ? (initialPanel as Panel) : null,
  );
  const [query, setQuery] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [boot, setBoot] = useState(true);
  const [counts, setCounts] = useState<Counts>({ unreadCount: 0, savedCount: 0, blockedCount: 0 });
  const media = useMediaPrefs();
  const [nickname, setNickname] = useState(user?.nickname || user?.displayName || user?.username || '');
  const [bio, setBio] = useState(user?.bio || '');
  const [profileUserId, setProfileUserId] = useState(user?.id ?? '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newPasswordConfirm, setNewPasswordConfirm] = useState('');
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteConfirm, setDeleteConfirm] = useState('');
  const [notes, setNotes] = useState<Note[]>([]);
  const [saved, setSaved] = useState<SavedPost[]>([]);
  const [blocked, setBlocked] = useState<Person[]>([]);
  const [blockQuery, setBlockQuery] = useState('');
  const [found, setFound] = useState<Person[]>([]);
  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const booted = useRef(false);
  if (user && user.id !== profileUserId) {
    setProfileUserId(user.id);
    setNickname(user.nickname || user.displayName || user.username);
    setBio(user.bio || '');
  }

  useEffect(() => {
    if (loading || booted.current) return;
    if (!user) {
      router.replace('/login');
      return;
    }
    booted.current = true;
    void apiGet<SettingsPayload>('/api/settings')
      .then((data) => {
        setUser(data.user);
        setCounts(data);
        setNickname(data.user.nickname || data.user.displayName || data.user.username);
        setBio(data.user.bio || '');
      })
      .catch((err) => setNote(err instanceof Error ? err.message : '설정을 불러오지 못했어요.'))
      .finally(() => setBoot(false));
  }, [loading, user, router, setUser]);

  useEffect(() => {
    if (panel !== 'notifications') return;
    let cancel = false;
    void (async () => {
      try {
        const data = await apiGet<{ notifications: Note[] }>('/api/notifications');
        if (cancel) return;
        setNotes(data.notifications);
        await apiPostJson('/api/notifications', {});
        if (!cancel) setCounts((prev) => ({ ...prev, unreadCount: 0 }));
      } catch (err) {
        if (!cancel) setNote(err instanceof Error ? err.message : '알림을 불러오지 못했어요.');
      }
    })();
    return () => {
      cancel = true;
    };
  }, [panel]);

  useEffect(() => {
    if (panel !== 'saved') return;
    let cancel = false;
    void apiGet<{ posts: SavedPost[] }>('/api/saved')
      .then((data) => {
        if (!cancel) setSaved(data.posts);
      })
      .catch((err) => {
        if (!cancel) setNote(err instanceof Error ? err.message : '저장 목록을 불러오지 못했어요.');
      });
    return () => {
      cancel = true;
    };
  }, [panel]);

  useEffect(() => {
    if (panel !== 'blocked') return;
    let cancel = false;
    void apiGet<{ users: Person[] }>('/api/blocks')
      .then((data) => {
        if (!cancel) setBlocked(data.users);
      })
      .catch((err) => {
        if (!cancel) setNote(err instanceof Error ? err.message : '차단 목록을 불러오지 못했어요.');
      });
    return () => {
      cancel = true;
    };
  }, [panel]);

  useEffect(() => {
    if (panel !== 'blocked') return;
    const q = blockQuery.trim();
    if (!q) return;
    const timer = window.setTimeout(() => {
      void apiGet<{ users: Person[] }>(`/api/users/search?q=${encodeURIComponent(q)}`)
        .then((data) => setFound(data.users))
        .catch(() => setFound([]));
    }, 220);
    return () => window.clearTimeout(timer);
  }, [blockQuery, panel]);

  const needsVerify = Boolean(verificationRequired && user && user.emailVerified === false);

  async function savePrefs(patch: Record<string, unknown>) {
    setNote('');
    setBusy(true);
    try {
      const data = await apiPatchJson<SettingsPayload>('/api/settings', patch);
      setUser(data.user);
      setCounts(data);
    } catch (err) {
      setNote(err instanceof Error ? err.message : '저장하지 못했어요.');
    } finally {
      setBusy(false);
    }
  }

  async function savePrivate(isPrivate: boolean) {
    setNote('');
    setBusy(true);
    try {
      const data = await apiPatchJson<{ user: ApiUser }>('/api/profile', { isPrivate });
      setUser(data.user);
      invalidateAppData();
    } catch (err) {
      setNote(err instanceof Error ? err.message : '공개 범위를 바꾸지 못했어요.');
    } finally {
      setBusy(false);
    }
  }

  async function onAvatarFile(file: File | null) {
    if (!file) return;
    setNote('');
    setBusy(true);
    try {
      const prepared = await prepareAvatarFile(file);
      const form = new FormData();
      form.append('image', prepared);
      const data = await apiPostForm<{ user: ApiUser }>('/api/profile/avatar', form);
      setUser(data.user);
      invalidateAppData();
      setNote('프로필 사진을 바꿨어요.');
    } catch (err) {
      setNote(err instanceof Error ? err.message : '사진을 올리지 못했어요.');
    } finally {
      setBusy(false);
      if (avatarInputRef.current) avatarInputRef.current.value = '';
    }
  }

  async function removeAvatar() {
    setNote('');
    setBusy(true);
    try {
      const data = await apiDelete<{ user: ApiUser }>('/api/profile/avatar');
      setUser(data.user);
      invalidateAppData();
      setNote('프로필 사진을 기본으로 되돌렸어요.');
    } catch (err) {
      setNote(err instanceof Error ? err.message : '사진을 지우지 못했어요.');
    } finally {
      setBusy(false);
    }
  }

  async function saveProfile() {
    setNote('');
    setBusy(true);
    try {
      const data = await apiPatchJson<{ user: ApiUser }>('/api/profile', { nickname, bio });
      setUser(data.user);
      invalidateAppData();
      setNickname(data.user.nickname || data.user.displayName);
      setBio(data.user.bio || '');
      setNote('프로필을 저장했어요.');
    } catch (err) {
      setNote(err instanceof Error ? err.message : '프로필을 저장하지 못했어요.');
    } finally {
      setBusy(false);
    }
  }

  async function changePassword() {
    setNote('');
    setBusy(true);
    try {
      await apiPostJson('/api/auth/password', { currentPassword, newPassword, newPasswordConfirm });
      setCurrentPassword('');
      setNewPassword('');
      setNewPasswordConfirm('');
      setNote('비밀번호를 바꿨어요.');
    } catch (err) {
      setNote(err instanceof Error ? err.message : '비밀번호를 바꾸지 못했어요.');
    } finally {
      setBusy(false);
    }
  }

  async function resend() {
    setBusy(true);
    setNote('');
    try {
      await apiPostJson('/api/auth/resend-verification', {});
      setNote('인증 메일을 다시 보냈어요.');
      await refresh();
    } catch (err) {
      setNote(err instanceof Error ? err.message : '메일을 보내지 못했어요.');
    } finally {
      setBusy(false);
    }
  }

  async function onLogout() {
    await logout();
    router.replace('/login');
  }

  async function onDelete() {
    setBusy(true);
    setNote('');
    try {
      await apiDelete('/api/auth/account', {
        password: deletePassword,
        confirm: deleteConfirm.trim(),
      });
      setUser(null);
      router.replace('/login');
    } catch (err) {
      setNote(err instanceof Error ? err.message : '계정을 삭제하지 못했어요.');
      setBusy(false);
    }
  }

  async function unblock(userId: string) {
    setBusy(true);
    try {
      await apiDelete(`/api/blocks?userId=${encodeURIComponent(userId)}`);
      setBlocked((prev) => prev.filter((person) => person.id !== userId));
      setFound((prev) => prev.map((person) => (person.id === userId ? { ...person, blockedByMe: false } : person)));
      setCounts((prev) => ({ ...prev, blockedCount: Math.max(0, prev.blockedCount - 1) }));
    } catch (err) {
      setNote(err instanceof Error ? err.message : '차단을 해제하지 못했어요.');
    } finally {
      setBusy(false);
    }
  }

  async function blockPerson(userId: string) {
    setBusy(true);
    try {
      await apiPostJson('/api/blocks', { userId });
      const data = await apiGet<{ users: Person[] }>('/api/blocks');
      setBlocked(data.users);
      setCounts((prev) => ({ ...prev, blockedCount: data.users.length }));
      setFound((prev) => prev.map((person) => (person.id === userId ? { ...person, blockedByMe: true } : person)));
    } catch (err) {
      setNote(err instanceof Error ? err.message : '차단하지 못했어요.');
    } finally {
      setBusy(false);
    }
  }

  async function unsave(postId: string) {
    try {
      await apiDelete(`/api/saved?postId=${encodeURIComponent(postId)}`);
      setSaved((prev) => prev.filter((post) => post.id !== postId));
      setCounts((prev) => ({ ...prev, savedCount: Math.max(0, prev.savedCount - 1) }));
    } catch (err) {
      setNote(err instanceof Error ? err.message : '저장을 해제하지 못했어요.');
    }
  }

  function updateMedia(patch: Partial<MediaPrefs>) {
    writeMediaPrefs({ ...media, ...patch });
  }

  const blockResults = blockQuery.trim() ? found : [];

  const q = query.trim().toLowerCase();
  const matches = (...parts: (string | number | undefined)[]) =>
    !q || parts.join(' ').toLowerCase().includes(q);

  const notifyOn = Boolean(
    user && (user.notifyLikes !== false || user.notifyComments !== false || user.notifyFollows !== false || user.notifyReminder !== false),
  );
  const reminderHour = user?.reminderHour ?? 21;
  const hourChoices = useMemo(() => {
    const set = new Set(HOURS);
    set.add(reminderHour);
    return [...set].sort((a, b) => a - b);
  }, [reminderHour]);

  if (loading || boot || !user) {
    return <PageLoader />;
  }

  const themeStatus = theme === 'light' ? '라이트' : '다크';
  const privacyStatus = user.isPrivate ? '비공개' : '전체 공개';

  function onBack() {
    if (deleteOpen) {
      setDeleteOpen(false);
      return;
    }
    if (panel) {
      if (fromProfile && panel === 'account') {
        let returnToProfile = false;
        try {
          returnToProfile = sessionStorage.getItem('haru.settingsReturn') === '/profile';
          sessionStorage.removeItem('haru.settingsReturn');
        } catch {
          /* ignore */
        }
        if (returnToProfile) router.back();
        else router.replace('/profile');
        return;
      }
      setPanel(null);
      setNote('');
      return;
    }
    router.push('/profile');
  }

  return (
    <>
      <header className="topbar settings-topbar lg-bar">
        <button
          type="button"
          className="settings-back"
          aria-label="뒤로"
          data-testid="settings-back"
          onClick={onBack}
        >
          <SettingsBackIcon />
        </button>
        <h1 data-testid="settings-title">{panel ? PANEL_TITLE[panel] : '설정'}</h1>
      </header>

      <div className="page settings-page">
        {panel ? null : (
          <form className="settings-search" role="search" onSubmit={(event) => event.preventDefault()}>
            <SettingsSearchIcon />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="검색"
              aria-label="설정 검색"
              data-testid="settings-search"
            />
          </form>
        )}

        {note ? (
          <p className="tagline lg-toast" data-testid="settings-note">
            {note}
          </p>
        ) : null}

        {panel === 'account' ? (
          <section className="settings-panel" data-testid="settings-panel-account">
            <div className="settings-avatar">
              <button
                type="button"
                className="settings-avatar-hit"
                aria-label="프로필 사진 바꾸기"
                data-testid="settings-avatar"
                disabled={busy}
                onClick={() => avatarInputRef.current?.click()}
              >
                <ProfileAvatar name={nickname || user.displayName} uri={user.avatarUri} size={96} />
              </button>
              <div className="settings-avatar-actions">
                <button type="button" disabled={busy} onClick={() => avatarInputRef.current?.click()}>
                  사진 변경
                </button>
                {user.avatarUri ? (
                  <button type="button" className="danger" disabled={busy} data-testid="settings-avatar-remove" onClick={() => void removeAvatar()}>
                    기본 이미지
                  </button>
                ) : null}
              </div>
              <input
                ref={avatarInputRef}
                className="settings-avatar-input"
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                data-testid="settings-avatar-input"
                onChange={(event) => void onAvatarFile(event.target.files?.[0] ?? null)}
              />
            </div>
            <p className="settings-lead">이메일과 로그인 방식, 프로필을 여기서 고쳐요.</p>
            <label className="field-label" htmlFor="settings-email">이메일</label>
            <input id="settings-email" className="auth-input" value={user.email} readOnly />
            <p className="settings-meta">로그인 · {providerLabel(user.authProvider)}</p>
            {needsVerify ? (
              <button className="auth-btn outline" type="button" disabled={busy} onClick={() => void resend()} data-testid="resend-verification">
                {busy ? '보내는 중…' : '인증 메일 다시 받기'}
              </button>
            ) : null}
            <label className="field-label" htmlFor="settings-nickname">닉네임</label>
            <input
              id="settings-nickname"
              className="auth-input"
              value={nickname}
              maxLength={20}
              onChange={(event) => setNickname(event.target.value)}
              data-testid="settings-nickname"
            />
            <label className="field-label" htmlFor="settings-bio">소개</label>
            <textarea
              id="settings-bio"
              className="auth-input settings-bio"
              value={bio}
              maxLength={150}
              onChange={(event) => setBio(event.target.value)}
              data-testid="settings-bio"
            />
            <button className="auth-btn" type="button" disabled={busy} onClick={() => void saveProfile()} data-testid="settings-save-profile">
              프로필 저장
            </button>
            {user.authProvider === 'email' ? (
              <div className="settings-subsection">
                <h2>비밀번호 변경</h2>
                <input
                  className="auth-input"
                  type="password"
                  autoComplete="current-password"
                  placeholder="현재 비밀번호"
                  value={currentPassword}
                  onChange={(event) => setCurrentPassword(event.target.value)}
                  data-testid="settings-current-password"
                />
                <input
                  className="auth-input"
                  type="password"
                  autoComplete="new-password"
                  placeholder="새 비밀번호"
                  value={newPassword}
                  onChange={(event) => setNewPassword(event.target.value)}
                  data-testid="settings-new-password"
                />
                <input
                  className="auth-input"
                  type="password"
                  autoComplete="new-password"
                  placeholder="새 비밀번호 확인"
                  value={newPasswordConfirm}
                  onChange={(event) => setNewPasswordConfirm(event.target.value)}
                  data-testid="settings-new-password-confirm"
                />
                <button className="auth-btn outline" type="button" disabled={busy} onClick={() => void changePassword()} data-testid="settings-change-password">
                  비밀번호 변경
                </button>
              </div>
            ) : (
              <p className="settings-lead">{providerLabel(user.authProvider)} 계정이에요. 비밀번호는 그 로그인에서 관리해요.</p>
            )}
          </section>
        ) : null}

        {panel === 'notifications' ? (
          <section className="settings-panel" data-testid="settings-panel-notifications">
            <p className="settings-lead">끄면 그 알림은 만들어지지 않아요. 하루 한 장 리마인더는 고른 시각 이후에, 오늘 기록이 없을 때만 도착해요.</p>
            <SwitchRow
              title="하루 한 장 리마인더"
              sub="오늘 기록을 잊지 않도록 알려 줘요."
              checked={user.notifyReminder !== false}
              disabled={busy}
              testId="settings-notify-reminder"
              onChange={(value) => void savePrefs({ notifyReminder: value })}
            />
            <div className="settings-hours" role="radiogroup" aria-label="리마인더 시간">
              {hourChoices.map((hour) => (
                <button
                  key={hour}
                  type="button"
                  role="radio"
                  aria-checked={reminderHour === hour}
                  className={reminderHour === hour ? 'on' : ''}
                  disabled={busy || user.notifyReminder === false}
                  onClick={() => void savePrefs({ reminderHour: hour })}
                >
                  {hourLabel(hour)}
                </button>
              ))}
            </div>
            <SwitchRow
              title="좋아요"
              checked={user.notifyLikes !== false}
              disabled={busy}
              testId="settings-notify-likes"
              onChange={(value) => void savePrefs({ notifyLikes: value })}
            />
            <SwitchRow
              title="댓글"
              checked={user.notifyComments !== false}
              disabled={busy}
              testId="settings-notify-comments"
              onChange={(value) => void savePrefs({ notifyComments: value })}
            />
            <SwitchRow
              title="팔로우"
              checked={user.notifyFollows !== false}
              disabled={busy}
              testId="settings-notify-follows"
              onChange={(value) => void savePrefs({ notifyFollows: value })}
            />
            <h2 className="settings-subhead">받은 알림</h2>
            {notes.length === 0 ? (
              <p className="settings-empty">아직 알림이 없어요.</p>
            ) : (
              <ul className="settings-list">
                {notes.map((item) => {
                  const href = noteHref(item);
                  return (
                    <li key={item.id} className="settings-note" data-testid="settings-notification">
                      <p>{item.text}</p>
                      <div className="settings-note-meta">
                        <time>{item.createdAtLabel}</time>
                        {href ? <Link href={href}>열기</Link> : null}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        ) : null}

        {panel === 'saved' ? (
          <section className="settings-panel" data-testid="settings-panel-saved">
            <p className="settings-lead">피드에서 저장한 하루한장이에요. 지난 기록 슬라이드는 Memories에서 봐요.</p>
            <Link href="/lookback" className="settings-link-card lg-card" data-testid="settings-open-memories">
              Memories 열기
            </Link>
            {saved.length === 0 ? (
              <p className="settings-empty">저장한 하루한장이 없어요.</p>
            ) : (
              <ul className="settings-list">
                {saved.map((post) => (
                  <li key={post.id} className="settings-saved">
                    <img src={withMediaWidth(post.imageUri, 128)} alt="" loading="lazy" decoding="async" />
                    <div>
                      <strong>{displayHandle(post.author) || '하루한장'}</strong>
                      <p>{post.caption || post.dayLabel || '오늘의 한 줄 없음'}</p>
                    </div>
                    <button type="button" onClick={() => void unsave(post.id)}>
                      해제
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        ) : null}

        {panel === 'privacy' ? (
          <section className="settings-panel" data-testid="settings-panel-privacy">
            <p className="settings-lead">비공개로 바꾸면 다른 사람의 피드와 탐색에서 내 하루한장이 빠져요. 나만 볼 수 있어요.</p>
            <Choice
              title="전체 공개"
              sub="확정한 하루한장이 피드와 탐색에 보여요."
              active={!user.isPrivate}
              disabled={busy}
              testId="settings-privacy-public"
              onClick={() => void savePrivate(false)}
            />
            <Choice
              title="비공개"
              sub="나만 내 하루한장을 볼 수 있어요."
              active={user.isPrivate}
              disabled={busy}
              testId="settings-privacy-private"
              onClick={() => void savePrivate(true)}
            />
          </section>
        ) : null}

        {panel === 'blocked' ? (
          <section className="settings-panel" data-testid="settings-panel-blocked">
            <p className="settings-lead">차단하면 서로의 하루한장, 댓글, 팔로우가 끊겨요. 여기서 다시 풀 수 있어요.</p>
            <form className="settings-search" role="search" onSubmit={(event) => event.preventDefault()}>
              <SettingsSearchIcon />
              <input
                type="search"
                value={blockQuery}
                onChange={(event) => setBlockQuery(event.target.value)}
                placeholder="닉네임으로 찾기"
                aria-label="차단할 사람 검색"
                data-testid="settings-block-search"
              />
            </form>
            {blockResults.length > 0 ? (
              <ul className="settings-list">
                {blockResults.map((person) => (
                  <li key={person.id} className="settings-person">
                    <div>
                      <strong>{displayHandle(person)}</strong>
                      <p>{person.displayName}</p>
                    </div>
                    {person.blockedByMe ? (
                      <button type="button" disabled={busy} onClick={() => void unblock(person.id)}>
                        해제
                      </button>
                    ) : (
                      <button type="button" disabled={busy} onClick={() => void blockPerson(person.id)} data-testid="settings-block-user">
                        차단
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            ) : null}
            <h2 className="settings-subhead">차단됨 {blocked.length}</h2>
            {blocked.length === 0 ? (
              <p className="settings-empty">차단한 사람이 없어요.</p>
            ) : (
              <ul className="settings-list">
                {blocked.map((person) => (
                  <li key={person.id} className="settings-person" data-testid="settings-blocked-user">
                    <div>
                      <strong>{displayHandle(person)}</strong>
                      <p>{person.displayName}</p>
                    </div>
                    <button type="button" disabled={busy} onClick={() => void unblock(person.id)} data-testid="settings-unblock">
                      차단 해제
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        ) : null}

        {panel === 'comments' ? (
          <section className="settings-panel" data-testid="settings-panel-comments">
            <p className="settings-lead">새 댓글을 누가 달 수 있는지 정해요. 이미 달린 댓글은 그대로 남아요.</p>
            <Choice
              title="모두"
              sub="내 하루한장을 볼 수 있는 사람은 댓글을 달 수 있어요."
              active={(user.commentsPolicy ?? 'everyone') === 'everyone'}
              disabled={busy}
              testId="settings-comments-everyone"
              onClick={() => void savePrefs({ commentsPolicy: 'everyone' })}
            />
            <Choice
              title="팔로워만"
              sub="나를 팔로우한 사람과 나만 댓글을 달 수 있어요."
              active={user.commentsPolicy === 'followers'}
              disabled={busy}
              testId="settings-comments-followers"
              onClick={() => void savePrefs({ commentsPolicy: 'followers' })}
            />
            <Choice
              title="끄기"
              sub="새 댓글을 받지 않아요. 피드에는 댓글 꺼짐으로 보여요."
              active={user.commentsPolicy === 'off'}
              disabled={busy}
              testId="settings-comments-off"
              onClick={() => void savePrefs({ commentsPolicy: 'off' })}
            />
          </section>
        ) : null}

        {panel === 'likes' ? (
          <section className="settings-panel" data-testid="settings-panel-likes">
            <p className="settings-lead">숨기면 내 하루한장의 좋아요 숫자가 피드 카드에서 사라져요. 좋아요를 누르는 일은 그대로예요.</p>
            <SwitchRow
              title="좋아요 수 숨기기"
              sub={user.hideLikeCounts ? '숫자가 숨겨져 있어요.' : '숫자가 보여요.'}
              checked={Boolean(user.hideLikeCounts)}
              disabled={busy}
              testId="settings-hide-likes"
              onChange={(value) => void savePrefs({ hideLikeCounts: value })}
            />
          </section>
        ) : null}

        {panel === 'media' ? (
          <section className="settings-panel" data-testid="settings-panel-media">
            <p className="settings-lead">이 브라우저에만 저장돼요.</p>
            <SwitchRow
              title="피드 영상 기본 음소거"
              sub="끄면 새로 재생되는 영상이 소리와 함께 시작해요."
              checked={media.feedMuted}
              testId="settings-feed-muted"
              onChange={(value) => updateMedia({ feedMuted: value })}
            />
            <SwitchRow
              title="저장 전 확인"
              sub="끄면 저장 질문 없이 바로 저장해요. 피드 공개는 확정할 때 적용돼요."
              checked={media.confirmUpload}
              testId="settings-confirm-upload"
              onChange={(value) => updateMedia({ confirmUpload: value })}
            />
          </section>
        ) : null}

        {panel === 'privacy-policy' ? (
          <section className="settings-panel" data-testid="settings-panel-privacy-policy">
            {PRIVACY_SECTIONS.map((section) => (
              <article key={section.title} className="settings-copy">
                <h2>{section.title}</h2>
                <p>{section.body}</p>
              </article>
            ))}
          </section>
        ) : null}

        {panel === 'terms' ? (
          <section className="settings-panel" data-testid="settings-panel-terms">
            {TERMS_SECTIONS.map((section) => (
              <article key={section.title} className="settings-copy">
                <h2>{section.title}</h2>
                <p>{section.body}</p>
              </article>
            ))}
          </section>
        ) : null}

        {panel === 'about' ? (
          <section className="settings-panel" data-testid="settings-panel-about">
            <p className="settings-about-name">하루한장</p>
            <p className="settings-about-en">One Day One Shot</p>
            <p className="settings-lead">하루에 한 장, 사진으로 오늘을 남겨요.</p>
            <p className="settings-meta" data-testid="settings-version">버전 {APP_VERSION}</p>
          </section>
        ) : null}

        {panel ? null : (
          <SettingsList
            query={q}
            matches={matches}
            user={user}
            theme={theme}
            themeStatus={themeStatus}
            privacyStatus={privacyStatus}
            notifyOn={notifyOn}
            unread={counts.unreadCount}
            savedCount={counts.savedCount}
            blockedCount={counts.blockedCount}
            media={media}
            onOpen={setPanel}
            onTheme={setTheme}
            onMemories={() => router.push('/lookback')}
            onLogout={() => void onLogout()}
            onDelete={() => {
              setDeletePassword('');
              setDeleteConfirm('');
              setNote('');
              setDeleteOpen(true);
            }}
          />
        )}
      </div>

      {deleteOpen ? (
        <div className="upload-dialog" role="presentation" onClick={() => !busy && setDeleteOpen(false)}>
          <div
            className="upload-dialog-card lg lg-sheet"
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-account-title"
            data-testid="settings-delete-dialog"
            onClick={(event) => event.stopPropagation()}
          >
            <p id="delete-account-title" className="upload-dialog-title">
              계정을 삭제할까요?
            </p>
            <p className="upload-dialog-copy">
              하루한장, 댓글, 팔로우, 알림이 함께 지워지고 되돌릴 수 없어요. 확인 문구에 탈퇴를 입력해 주세요.
            </p>
            {user.authProvider === 'email' ? (
              <input
                className="auth-input"
                type="password"
                autoComplete="current-password"
                placeholder="비밀번호"
                value={deletePassword}
                onChange={(event) => setDeletePassword(event.target.value)}
                data-testid="settings-delete-password"
              />
            ) : null}
            <input
              className="auth-input"
              value={deleteConfirm}
              placeholder="탈퇴"
              aria-label="확인 문구"
              onChange={(event) => setDeleteConfirm(event.target.value)}
              data-testid="settings-delete-confirm"
            />
            {note ? <p className="auth-error">{note}</p> : null}
            <button
              className="auth-btn danger"
              type="button"
              disabled={busy || deleteConfirm.trim() !== '탈퇴' || (user.authProvider === 'email' && !deletePassword)}
              onClick={() => void onDelete()}
              data-testid="settings-delete-submit"
            >
              {busy ? '삭제하는 중…' : '회원 탈퇴'}
            </button>
            <button className="auth-btn outline" type="button" disabled={busy} onClick={() => setDeleteOpen(false)}>
              취소
            </button>
          </div>
        </div>
      ) : null}
    </>
  );
}

function SettingsList({
  query,
  matches,
  user,
  theme,
  themeStatus,
  privacyStatus,
  notifyOn,
  unread,
  savedCount,
  blockedCount,
  media,
  onOpen,
  onTheme,
  onMemories,
  onLogout,
  onDelete,
}: {
  query: string;
  matches: (...parts: (string | number | undefined)[]) => boolean;
  user: ApiUser;
  theme: 'dark' | 'light';
  themeStatus: string;
  privacyStatus: string;
  notifyOn: boolean;
  unread: number;
  savedCount: number;
  blockedCount: number;
  media: MediaPrefs;
  onOpen: (panel: Panel) => void;
  onTheme: (theme: 'dark' | 'light') => void;
  onMemories: () => void;
  onLogout: () => void;
  onDelete: () => void;
}) {
  const showTheme = matches('화면 테마', '다크', '라이트', '테마', themeStatus);
  const account = matches('계정 정보', '이메일', '비밀번호', '프로필', '닉네임', providerLabel(user.authProvider), user.email);
  const notifications = matches('알림', '리마인더', '좋아요', '댓글', '팔로우', unread ? `${unread}` : notifyOn ? '켜짐' : '꺼짐');
  const savedRow = matches('저장됨', '보관', 'Memories', '메모리', savedCount);
  const memories = matches('Memories', '메모리', '보관', '룩백', '추억');
  const privacy = matches('프로필 공개 범위', '공개', '비공개', privacyStatus);
  const blockedRow = matches('차단됨', '차단', blockedCount);
  const comments = matches('댓글 설정', '댓글', commentsLabel(user.commentsPolicy));
  const likes = matches('좋아요 수 숨기기', '좋아요', user.hideLikeCounts ? '숨김' : '표시');
  const mediaRow = matches('미디어 기본 설정', '음소거', '영상', '업로드', media.feedMuted ? '음소거' : '소리');
  const privacyPolicy = matches('개인정보 보호', '개인정보');
  const terms = matches('이용약관', '약관');
  const about = matches('앱 정보', '버전', '하루한장', APP_VERSION);
  const logout = matches('로그아웃');
  const remove = matches('회원 탈퇴', '탈퇴');

  const sections = [
    {
      title: '내 계정',
      visible: account || showTheme,
      body: (
        <>
          {account ? (
            <Row icon="user" label="계정 정보" value={providerLabel(user.authProvider)} testId="settings-row-account" onClick={() => onOpen('account')} />
          ) : null}
          {showTheme ? (
            <div className="settings-row settings-row-static" data-testid="theme-row">
              <span className="settings-row-icon">
                <SettingsIcon name="moon" />
              </span>
              <span className="settings-row-label">화면 테마</span>
              <div className="theme-toggle lg" role="group" aria-label="테마 선택">
                <button type="button" className={theme === 'dark' ? 'active' : ''} data-testid="theme-dark" aria-pressed={theme === 'dark'} onClick={() => onTheme('dark')}>
                  다크
                </button>
                <button type="button" className={theme === 'light' ? 'active' : ''} data-testid="theme-light" aria-pressed={theme === 'light'} onClick={() => onTheme('light')}>
                  라이트
                </button>
              </div>
            </div>
          ) : null}
        </>
      ),
    },
    {
      title: '내 하루한장 사용 방식',
      visible: notifications || savedRow || memories,
      body: (
        <>
          {notifications ? (
            <Row
              icon="bell"
              label="알림"
              value={unread > 0 ? String(unread) : notifyOn ? '켜짐' : '꺼짐'}
              testId="settings-row-notifications"
              onClick={() => onOpen('notifications')}
            />
          ) : null}
          {savedRow ? (
            <Row icon="bookmark" label="저장됨" value={String(savedCount)} testId="settings-row-saved" onClick={() => onOpen('saved')} />
          ) : null}
          {memories ? (
            <Row icon="film" label="Memories" testId="settings-row-memories" onClick={onMemories} />
          ) : null}
        </>
      ),
    },
    {
      title: '내 콘텐츠를 볼 수 있는 사람',
      visible: privacy || blockedRow,
      body: (
        <>
          {privacy ? (
            <Row icon="lock" label="프로필 공개 범위" value={privacyStatus} testId="settings-row-privacy" onClick={() => onOpen('privacy')} />
          ) : null}
          {blockedRow ? (
            <Row icon="ban" label="차단됨" value={String(blockedCount)} testId="settings-row-blocked" onClick={() => onOpen('blocked')} />
          ) : null}
        </>
      ),
    },
    {
      title: '다른 사람이 나와 소통할 수 있는 방법',
      visible: comments || likes,
      body: (
        <>
          {comments ? (
            <Row icon="chat" label="댓글 설정" value={commentsLabel(user.commentsPolicy)} testId="settings-row-comments" onClick={() => onOpen('comments')} />
          ) : null}
          {likes ? (
            <Row
              icon="heart"
              label="좋아요 수 숨기기"
              value={user.hideLikeCounts ? '숨김' : '표시'}
              testId="settings-row-likes"
              onClick={() => onOpen('likes')}
            />
          ) : null}
        </>
      ),
    },
    {
      title: '내 앱 및 미디어',
      visible: mediaRow,
      body: mediaRow ? (
        <Row
          icon="image"
          label="미디어 기본 설정"
          value={media.feedMuted ? '음소거' : '소리'}
          testId="settings-row-media"
          onClick={() => onOpen('media')}
        />
      ) : null,
    },
    {
      title: '더 많은 정보 및 지원',
      visible: privacyPolicy || terms || about,
      body: (
        <>
          {privacyPolicy ? (
            <Row icon="shield" label="개인정보 보호" testId="settings-row-privacy-policy" onClick={() => onOpen('privacy-policy')} />
          ) : null}
          {terms ? <Row icon="doc" label="이용약관" testId="settings-row-terms" onClick={() => onOpen('terms')} /> : null}
          {about ? (
            <Row icon="info" label="앱 정보" value={APP_VERSION} testId="settings-row-about" onClick={() => onOpen('about')} />
          ) : null}
        </>
      ),
    },
    {
      title: '로그인',
      visible: logout || remove,
      body: (
        <>
          {logout ? (
            <button type="button" className="settings-row danger" data-testid="settings-logout" onClick={onLogout}>
              <span className="settings-row-label">로그아웃</span>
            </button>
          ) : null}
          {remove ? (
            <button type="button" className="settings-row danger" data-testid="settings-delete" onClick={onDelete}>
              <span className="settings-row-label">회원 탈퇴</span>
            </button>
          ) : null}
        </>
      ),
    },
  ].filter((section) => section.visible);

  if (!query && sections.length === 0) return null;
  if (query && sections.length === 0) {
    return <p className="settings-empty">해당하는 설정이 없어요.</p>;
  }

  return (
    <>
      {sections.map((section) => (
        <section key={section.title} className="settings-section">
          <h2>{section.title}</h2>
          {section.body}
        </section>
      ))}
    </>
  );
}

function Row({
  icon,
  label,
  value,
  testId,
  onClick,
}: {
  icon: IconName;
  label: string;
  value?: string;
  testId: string;
  onClick: () => void;
}) {
  return (
    <button type="button" className="settings-row" data-testid={testId} onClick={onClick}>
      <span className="settings-row-icon">
        <SettingsIcon name={icon} />
      </span>
      <span className="settings-row-label">{label}</span>
      {value ? <span className="settings-row-value">{value}</span> : null}
      <span className="settings-row-chevron" aria-hidden>
        ›
      </span>
    </button>
  );
}

function SwitchRow({
  title,
  sub,
  checked,
  disabled,
  testId,
  onChange,
}: {
  title: string;
  sub?: string;
  checked: boolean;
  disabled?: boolean;
  testId: string;
  onChange: (value: boolean) => void;
}) {
  return (
    <div className="settings-switch-row">
      <span>
        <strong>{title}</strong>
        {sub ? <em>{sub}</em> : null}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={title}
        className={`settings-switch${checked ? ' on' : ''}`}
        disabled={disabled}
        data-testid={testId}
        onClick={() => onChange(!checked)}
      >
        <span />
      </button>
    </div>
  );
}

function Choice({
  title,
  sub,
  active,
  disabled,
  testId,
  onClick,
}: {
  title: string;
  sub: string;
  active: boolean;
  disabled?: boolean;
  testId: string;
  onClick: () => void;
}) {
  return (
    <button type="button" className={`settings-choice lg-card${active ? ' on' : ''}`} aria-pressed={active} disabled={disabled} data-testid={testId} onClick={onClick}>
      <span>
        <strong>{title}</strong>
        <em>{sub}</em>
      </span>
      <i aria-hidden />
    </button>
  );
}
