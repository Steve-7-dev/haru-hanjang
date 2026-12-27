'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { FormEvent, useEffect, useState } from 'react';

import { IgAuthShell } from '@/components/web/IgShell';
import { OAuthButtons } from '@/components/web/OAuthButtons';
import { useAuth } from '@/components/web/AuthProvider';
import { PageLoader } from '@/components/web/CycleLoader';
import { apiPostJson, type ApiUser } from '@/lib/client/api';
import {
  ERR_PASSWORD_MISMATCH,
  MAX_NICKNAME_LEN,
  validateNickname,
  validatePasswordConfirm,
} from '@/lib/validation';

export default function RegisterPage() {
  const { user, loading, setUser } = useAuth();
  const router = useRouter();
  const [step, setStep] = useState(1);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [passwordConfirm, setPasswordConfirm] = useState('');
  const [nickname, setNickname] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!loading && user) router.replace('/feed');
  }, [loading, user, router]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    if (step === 1) {
      if (!email.includes('@')) {
        setError('올바른 이메일을 입력해 주세요.');
        return;
      }
      setStep(2);
      return;
    }
    if (step === 2) {
      if (password.length < 8) {
        setError('비밀번호는 8자 이상이어야 해요.');
        return;
      }
      const mismatch = validatePasswordConfirm(password, passwordConfirm);
      if (mismatch) {
        setError(mismatch);
        return;
      }
      setStep(3);
      return;
    }
    const mismatch = validatePasswordConfirm(password, passwordConfirm);
    if (mismatch) {
      setError(mismatch);
      setStep(2);
      return;
    }
    const nickErr = validateNickname(nickname);
    if (nickErr) {
      setError(nickErr);
      return;
    }
    setBusy(true);
    try {
      const data = await apiPostJson<{ user: ApiUser }>('/api/auth/register', {
        email,
        password,
        passwordConfirm,
        nickname,
      });
      setUser(data.user);
      router.replace('/feed');
    } catch (err) {
      const msg = err instanceof Error ? err.message : '가입에 실패했어요.';
      setError(msg);
      if (msg === ERR_PASSWORD_MISMATCH) setStep(2);
    } finally {
      setBusy(false);
    }
  }

  if (loading || user) {
    return <PageLoader />;
  }

  return (
    <IgAuthShell
      secondary={
        <>
          이미 계정이 있나요? <Link href="/login">로그인</Link>
        </>
      }
    >
      <p className="tagline">친구들의 사진과 동영상을 보려면 가입하세요.</p>
      <form onSubmit={onSubmit} style={{ width: '100%' }} data-testid="register-form">
        <p className="field-label">단계 {step} / 3</p>
        {step === 1 ? (
          <input
            className="auth-input"
            placeholder="이메일"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        ) : null}
        {step === 2 ? (
          <>
            <input
              className="auth-input"
              placeholder="비밀번호"
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              data-testid="register-password"
            />
            <input
              className="auth-input"
              placeholder="비밀번호 확인"
              type="password"
              autoComplete="new-password"
              value={passwordConfirm}
              onChange={(e) => setPasswordConfirm(e.target.value)}
              data-testid="register-password-confirm"
            />
          </>
        ) : null}
        {step === 3 ? (
          <>
            <input
              className="auth-input"
              placeholder="닉네임"
              autoComplete="nickname"
              value={nickname}
              maxLength={MAX_NICKNAME_LEN}
              onChange={(e) => setNickname(e.target.value)}
              data-testid="register-nickname"
            />
            <p className="field-label" style={{ marginTop: 8 }}>
              한글·영문·숫자와 . _ 를 쓸 수 있어요. 다른 사람과 겹치지 않는 이름으로 보여요.
            </p>
          </>
        ) : null}
        {error ? (
          <p className="auth-error" data-testid="register-error">
            {error}
          </p>
        ) : null}
        <button
          className="auth-btn"
          type="submit"
          disabled={busy || (step === 3 && !nickname.trim())}
          data-testid="register-next"
        >
          {step < 3 ? '다음' : busy ? '가입 중…' : '가입하기'}
        </button>
        {step > 1 ? (
          <button
            className="auth-btn outline"
            type="button"
            onClick={() => {
              setError('');
              setStep((s) => s - 1);
            }}
          >
            뒤로
          </button>
        ) : null}
      </form>
      {step === 1 ? <OAuthButtons /> : null}
    </IgAuthShell>
  );
}
