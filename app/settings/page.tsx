'use client';

import { Suspense } from 'react';

import { PageLoader } from '@/components/web/CycleLoader';
import { SettingsScreen } from '@/components/web/settings/SettingsScreen';

export default function SettingsPage() {
  return (
    <Suspense fallback={<PageLoader />}>
      <SettingsScreen />
    </Suspense>
  );
}
