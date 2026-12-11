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
 * App sans: Nanum Square Round (Hangul), self-hosted via next/font/local.
 * Weights map to nearest faces (no 500/600 masters).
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
    {
      path: '../assets/fonts/web/NanumSquareRoundB.woff2',
      weight: '600',
      style: 'normal',
    },
    {
      path: '../assets/fonts/web/NanumSquareRoundB.woff2',
      weight: '700',
      style: 'normal',
    },
    {
      path: '../assets/fonts/web/NanumSquareRoundEB.woff2',
      weight: '800',
      style: 'normal',
    },
  ],
  display: 'swap',
  variable: '--font-sans',
  preload: true,
  fallback: ['-apple-system', 'system-ui', 'sans-serif'],
});

export const appFontVariables = `${fontSans.variable} ${fontScript.variable}`;
