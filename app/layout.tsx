import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';

import { AuthProvider } from '@/components/web/AuthProvider';
import { ThemeProvider } from '@/components/web/ThemeProvider';
import { DEFAULT_THEME, THEME_STORAGE_KEY } from '@/lib/client/theme';
import { appFontVariables, fontSans } from '@/lib/fonts';
import { verificationRequired } from '@/lib/server/email/verification';
import { getSessionUser, publicUser } from '@/lib/server/session';
import '@/styles/globals.css';
import '@/styles/hangul-faces.css';

export const metadata: Metadata = {
  title: '하루한장',
  description: '하루에 한 장, 사진으로 기록하기',
  applicationName: '하루한장',
  appleWebApp: {
    capable: true,
    title: '하루한장',
    statusBarStyle: 'black-translucent',
  },
  icons: {
    icon: [
      { url: '/favicon.png', sizes: '48x48', type: 'image/png' },
      { url: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { url: '/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
    apple: [{ url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
  },
  manifest: '/manifest.json',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: [
    { media: '(prefers-color-scheme: dark)', color: '#0B0B0D' },
    { media: '(prefers-color-scheme: light)', color: '#F4F4F6' },
    { color: '#0B0B0D' },
  ],
};

const themeBootScript = `(() => {
  try {
    const raw = localStorage.getItem(${JSON.stringify(THEME_STORAGE_KEY)});
    const theme = raw === 'light' || raw === 'dark' ? raw : ${JSON.stringify(DEFAULT_THEME)};
    document.documentElement.setAttribute('data-theme', theme);
    document.documentElement.style.colorScheme = theme;
  } catch (_) {
    document.documentElement.setAttribute('data-theme', ${JSON.stringify(DEFAULT_THEME)});
    document.documentElement.style.colorScheme = ${JSON.stringify(DEFAULT_THEME)};
  }
})();`;

export default async function RootLayout({ children }: { children: ReactNode }) {
  const session = await getSessionUser();
  const initialUser = session ? publicUser(session) : null;

  return (
    <html
      lang="ko"
      data-theme={DEFAULT_THEME}
      className={`${appFontVariables} ${fontSans.className}`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeBootScript }} />
      </head>
      <body>
        <ThemeProvider>
          <AuthProvider
            initialUser={initialUser}
            initialReady
            initialVerificationRequired={verificationRequired()}
          >
            <div className="app-shell">{children}</div>
          </AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
