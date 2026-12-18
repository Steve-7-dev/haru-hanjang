'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

import { useAuth } from '@/components/web/AuthProvider';
import { useTheme } from '@/components/web/ThemeProvider';
import { apiPostJson } from '@/lib/client/api';

export default function SettingsPage() {
  const { user, loading, logout, refresh, verificationRequired } = useAuth();
  const { theme, setTheme } = useTheme();
  const router = useRouter();
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const needsVerify = Boolean(verificationRequired && user && user.emailVerified === false);

  useEffect(() => {
    if (loading) return;
    if (!user) router.replace('/login');
  }, [loading, user, router]);

  async function onLogout() {
    await logout();
    router.replace('/login');
  }

  async function onResend() {
    setBusy(true);
    setNote('');
    try {
      await apiPostJson('/api/auth/resend-verification', {});
      setNote('인증 메일을 다시 보냈어요. 받은편지함을 확인해 주세요.');
      await refresh();
    } catch (err) {
      setNote(err instanceof Error ? err.message : '메일을 보내지 못했어요.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <header className="topbar settings-topbar">
        <Link href="/profile" className="settings-back" aria-label="뒤로" data-testid="settings-back">
          <svg className="settings-back-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
            <path
              d="M15 6.25 9.25 12 15 17.75"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.85"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </Link>
        <h1 data-testid="settings-title">설정</h1>
      </header>
      <div className="page">
        <p className="tagline" style={{ textAlign: 'left' }}>
          {user?.email}
        </p>

        <div className="theme-row" data-testid="theme-row">
          <div className="theme-row-copy">
            <strong>화면 테마</strong>
            <span>기본은 다크 스튜디오. 라이트도 선택할 수 있어요.</span>
          </div>
          <div className="theme-toggle" role="group" aria-label="테마 선택">
            <button
              type="button"
              className={theme === 'dark' ? 'active' : ''}
              data-testid="theme-dark"
              aria-pressed={theme === 'dark'}
              onClick={() => setTheme('dark')}
            >
              다크
            </button>
            <button
              type="button"
              className={theme === 'light' ? 'active' : ''}
              data-testid="theme-light"
              aria-pressed={theme === 'light'}
              onClick={() => setTheme('light')}
            >
              라이트
            </button>
          </div>
        </div>

        {needsVerify ? (
          <div style={{ marginBottom: 16 }} data-testid="verify-email-banner">
            <p className="auth-error" style={{ marginBottom: 8 }}>
              이메일 인증이 아직 끝나지 않았어요. 인증 전에는 사진을 올릴 수 없어요.
            </p>
            <button
              className="auth-btn"
              type="button"
              disabled={busy}
              onClick={() => void onResend()}
              data-testid="resend-verification"
            >
              {busy ? '보내는 중…' : '인증 메일 다시 받기'}
            </button>
          </div>
        ) : null}
        {note ? <p className="tagline" style={{ textAlign: 'left' }}>{note}</p> : null}
        <button className="auth-btn outline" type="button" onClick={() => void onLogout()}>
          로그아웃
        </button>
      </div>
    </>
  );
}
