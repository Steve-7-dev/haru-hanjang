import type { ReactNode } from 'react';
import Link from 'next/link';

import { BrandWordmark } from '@/components/web/BrandWordmark';

export function IgAuthShell({
  children,
  secondary,
}: {
  children: ReactNode;
  secondary?: ReactNode;
}) {
  return (
    <div className="auth-root">
      <div style={{ width: '100%', maxWidth: 350 }}>
        <div className="auth-card">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            className="brand-mark"
            src="/brand-mark.png"
            alt="하루한장"
            width={88}
            height={88}
            decoding="async"
          />
          <BrandWordmark className="wordmark" />
          {children}
        </div>
        {secondary ? <div className="auth-secondary">{secondary}</div> : null}
        <p className="auth-footer" style={{ textAlign: 'center' }}>
          One Day One Shot
        </p>
      </div>
    </div>
  );
}

export function AppNav({ active }: { active: 'feed' | 'create' | 'explore' | 'profile' }) {
  return (
    <nav className="nav" data-testid="app-tab-bar" aria-label="하단 탭">
      <Link href="/feed" className={active === 'feed' ? 'active' : ''} data-testid="tab-feed">
        홈
      </Link>
      <Link
        href="/explore"
        className={active === 'explore' ? 'active' : ''}
        data-testid="tab-explore"
      >
        탐색
      </Link>
      <Link
        href="/create"
        className={`nav-upload${active === 'create' ? ' active' : ''}`}
        aria-label="업로드"
        data-testid="tab-upload"
      >
        <span className="nav-upload-btn" aria-hidden>
          +
        </span>
      </Link>
      <Link
        href="/profile"
        className={active === 'profile' ? 'active' : ''}
        data-testid="tab-profile"
      >
        프로필
      </Link>
    </nav>
  );
}
