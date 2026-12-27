'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';

import { useAuth } from '@/components/web/AuthProvider';
import { CycleLoader, PageLoader } from '@/components/web/CycleLoader';
import { UploadComposer } from '@/components/web/create/UploadComposer';
import { useNavVisibility } from '@/components/web/NavVisibility';
import { apiGet, type TodayStatus } from '@/lib/client/api';
import { readCache, writeCache } from '@/lib/client/queryCache';

export default function CreatePage() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const { setHidden } = useNavVisibility();
  const [status, setStatus] = useState<TodayStatus | null>(() => readCache<TodayStatus>('today') ?? null);
  const [error, setError] = useState('');
  const [flowActive, setFlowActive] = useState(false);

  const load = useCallback(async () => {
    const data = await apiGet<TodayStatus>('/api/posts/today');
    writeCache('today', data);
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

  useEffect(() => {
    setHidden(flowActive);
    return () => setHidden(false);
  }, [flowActive, setHidden]);

  if (!loading && !user) {
    return <PageLoader />;
  }

  if (loading || !user || !status) {
    return <CycleLoader size="compact" />;
  }

  return (
    <>
      <UploadComposer
        status={status}
        onStatusChange={(next) => {
          writeCache('today', next);
          setStatus(next);
        }}
        onFlowActiveChange={setFlowActive}
      />
      {error ? (
        <div className="page">
          <p className="auth-error">{error}</p>
        </div>
      ) : null}
    </>
  );
}
