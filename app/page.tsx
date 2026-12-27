'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

import { useAuth } from '@/components/web/AuthProvider';
import { PageLoader } from '@/components/web/CycleLoader';

export default function HomePage() {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (loading) return;
    router.replace(user ? '/feed' : '/login');
  }, [loading, user, router]);

  return <PageLoader />;
}
