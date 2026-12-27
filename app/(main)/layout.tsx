'use client';

import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';

import { AppNav } from '@/components/web/IgShell';
import { NavVisibilityProvider, useNavVisibility } from '@/components/web/NavVisibility';

function activeTab(pathname: string): 'feed' | 'create' | 'explore' | 'profile' {
  if (pathname.startsWith('/explore')) return 'explore';
  if (pathname.startsWith('/create')) return 'create';
  if (pathname.startsWith('/profile') || pathname.startsWith('/lookback')) return 'profile';
  return 'feed';
}

function MainShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { hidden } = useNavVisibility();
  return (
    <>
      {children}
      {hidden ? null : <AppNav active={activeTab(pathname)} />}
    </>
  );
}

export default function MainLayout({ children }: { children: ReactNode }) {
  return (
    <NavVisibilityProvider>
      <MainShell>{children}</MainShell>
    </NavVisibilityProvider>
  );
}
