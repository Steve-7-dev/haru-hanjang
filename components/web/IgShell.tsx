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
        <div className="auth-card lg lg-card">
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
        {secondary ? <div className="auth-secondary lg-card">{secondary}</div> : null}
        <p className="auth-footer" style={{ textAlign: 'center' }}>
          One Day One Shot
        </p>
      </div>
    </div>
  );
}

function IconHome() {
  return (
    <svg className="nav-icon" viewBox="0 0 24 24" aria-hidden focusable="false">
      <path
        d="M4.5 10.5 12 4l7.5 6.5V20a1.5 1.5 0 0 1-1.5 1.5h-4.25v-5.25h-3.5V21.5H6A1.5 1.5 0 0 1 4.5 20V10.5Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function IconExplore() {
  return (
    <svg className="nav-icon" viewBox="0 0 24 24" aria-hidden focusable="false">
      <circle cx="11" cy="11" r="6.25" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <path
        d="M16.2 16.2 20 20"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

function IconPlus() {
  return (
    <svg className="nav-icon" viewBox="0 0 24 24" aria-hidden focusable="false">
      <path
        d="M12 5.5v13M5.5 12h13"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

function IconProfile() {
  return (
    <svg className="nav-icon" viewBox="0 0 24 24" aria-hidden focusable="false">
      <circle cx="12" cy="9" r="3.25" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <path
        d="M5.75 19.25a6.25 6.25 0 0 1 12.5 0"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function AppNav({ active }: { active: 'feed' | 'create' | 'explore' | 'profile' }) {
  return (
    <nav className="nav lg lg-dock" data-testid="app-tab-bar" aria-label="하단 탭">
      <Link
        href="/feed"
        className={active === 'feed' ? 'active' : ''}
        aria-label="홈"
        data-testid="tab-feed"
      >
        <span className="nav-pill">
          <IconHome />
        </span>
      </Link>
      <Link
        href="/explore"
        className={active === 'explore' ? 'active' : ''}
        aria-label="탐색"
        data-testid="tab-explore"
      >
        <span className="nav-pill">
          <IconExplore />
        </span>
      </Link>
      <Link
        href="/create"
        className={`nav-upload${active === 'create' ? ' active' : ''}`}
        aria-label="업로드"
        data-testid="tab-upload"
      >
        <span className="nav-pill">
          <IconPlus />
        </span>
      </Link>
      <Link
        href="/profile"
        className={active === 'profile' ? 'active' : ''}
        aria-label="프로필"
        data-testid="tab-profile"
      >
        <span className="nav-pill">
          <IconProfile />
        </span>
      </Link>
    </nav>
  );
}
