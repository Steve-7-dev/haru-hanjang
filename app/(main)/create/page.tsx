'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';

import { useAuth } from '@/components/web/AuthProvider';
import { UploadComposer } from '@/components/web/create/UploadComposer';
import { AppNav } from '@/components/web/IgShell';
import { apiGet, type TodayStatus } from '@/lib/client/api';

export default function CreatePage() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const [status, setStatus] = useState<TodayStatus | null>(null);
  const [error, setError] = useState('');
  const [flowActive, setFlowActive] = useState(false);

  const load = useCallback(async () => {
    const data = await apiGet<TodayStatus>('/api/posts/today');
    setStatus(data);
  }, []);

  useEffect(() => {
    if (loading) return;
    if (!user) {
      router.replace('/login');
      return;
    }
    void load().catch((err) =>
      setError(err instanceof Error ? err.message : '오늘 상태를 불러오지 못했어요.'),
    );
  }, [loading, user, router, load]);

  if (loading || !user || !status) {
    return (
      <div className="auth-root">
        <p className="tagline">불러오는 중…</p>
      </div>
    );
  }

  return (
    <>
      <UploadComposer
        status={status}
        onStatusChange={setStatus}
        onFlowActiveChange={setFlowActive}
      />
      {error ? (
        <div className="page">
          <p className="auth-error">{error}</p>
        </div>
      ) : null}
      {flowActive ? null : <AppNav active="create" />}
    </>
  );
}
