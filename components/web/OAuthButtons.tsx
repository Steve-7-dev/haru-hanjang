'use client';

import { useEffect, useState } from 'react';

type Providers = { google: boolean; apple: boolean };

function GoogleGlyph() {
  return (
    <svg className="oauth-glyph" viewBox="0 0 48 48" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </svg>
  );
}

function AppleGlyph() {
  return (
    <svg className="oauth-glyph" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="currentColor"
        d="M16.365 1.43c0 1.14-.42 2.2-1.18 3.01-.79.84-2.1 1.49-3.2 1.4-.14-1.1.4-2.26 1.15-3.05.8-.86 2.2-1.48 3.23-1.36zM20.9 17.2c-.55 1.27-.82 1.84-1.53 2.96-.99 1.56-2.39 3.5-4.12 3.52-1.54.02-1.94-.99-4.04-.98-2.1.01-2.54.99-4.08.97-1.73-.02-3.05-1.77-4.04-3.33C1.1 17.34.1 13.3 1.95 10.52c1.17-1.77 3.03-2.81 4.77-2.81 1.78 0 2.9 1 4.38 1 1.43 0 2.3-1.01 4.36-1.01 1.56 0 3.21.85 4.38 2.32-3.85 2.11-3.23 7.61.06 6.18z"
      />
    </svg>
  );
}

export function OAuthButtons() {
  const [providers, setProviders] = useState<Providers>({ google: false, apple: false });

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch('/api/auth/oauth/providers', { cache: 'no-store' });
        if (!res.ok) return;
        const data = (await res.json()) as Providers;
        if (!cancelled) setProviders({ google: !!data.google, apple: !!data.apple });
      } catch {
        /* hide buttons when probe fails */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  if (!providers.google && !providers.apple) return null;

  return (
    <div className="oauth-block" data-testid="oauth-buttons">
      <div className="oauth-divider" role="separator">
        <span>또는</span>
      </div>
      {providers.google ? (
        <a className="oauth-btn google" href="/api/auth/oauth/google" data-testid="oauth-google">
          <GoogleGlyph />
          <span>Google로 계속</span>
        </a>
      ) : null}
      {providers.apple ? (
        <a className="oauth-btn apple" href="/api/auth/oauth/apple" data-testid="oauth-apple">
          <AppleGlyph />
          <span>Apple로 계속</span>
        </a>
      ) : null}
    </div>
  );
}
