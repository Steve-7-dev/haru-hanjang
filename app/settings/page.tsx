'use client';

import { Suspense } from 'react';

import { SettingsScreen } from '@/components/web/settings/SettingsScreen';

export default function SettingsPage() {
  return (
    <Suspense
      fallback={
        <div className="auth-root">
          <p className="tagline">불러오는 중…</p>
        </div>
      }
    >
      <SettingsScreen />
    </Suspense>
  );
}
