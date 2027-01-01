import { Grand_Hotel } from 'next/font/google';
import localFont from 'next/font/local';

/**
 * Brand script for "One Day One Shot" wordmarks.
 * next/font/google self-hosts at build time → CSP font-src 'self'.
 */
export const fontScript = Grand_Hotel({
  weight: '400',
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-script',
  preload: true,
});

/**
 * App sans: Nanum Square Round Regular only on the critical path.
 * Bold / ExtraBold faces are declared in hangul-faces.css and load when used,
 * so first paint does not preload ~450KB of unused Hangul weights.
 * Family name stays `fontSans` so those faces join this next/font family.
 */
export const fontSans = localFont({
  src: [
    {
      path: '../assets/fonts/web/NanumSquareRoundR.woff2',
      weight: '400',
      style: 'normal',
    },
    {
      path: '../assets/fonts/web/NanumSquareRoundR.woff2',
      weight: '500',
      style: 'normal',
    },
  ],
  display: 'swap',
  variable: '--font-sans',
  preload: true,
  fallback: ['-apple-system', 'system-ui', 'sans-serif'],
});

export const appFontVariables = `${fontSans.variable} ${fontScript.variable}`;
