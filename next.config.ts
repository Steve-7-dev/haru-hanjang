import type { NextConfig } from 'next';

const securityHeaders = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'X-Frame-Options', value: 'DENY' },
  {
    key: 'Permissions-Policy',
    value: 'camera=(), microphone=(), geolocation=(), payment=()',
  },
  {
    key: 'Strict-Transport-Security',
    value: 'max-age=63072000; includeSubDomains; preload',
  },
  {
    key: 'Content-Security-Policy',
    // Allow Next hydration + Google/Apple OAuth redirects; block framing.
    value: [
      "default-src 'self'",
      "base-uri 'self'",
      "object-src 'none'",
      "frame-ancestors 'none'",
      // Next needs inline styles/scripts for hydration; drop unsafe-eval.
      "script-src 'self' 'unsafe-inline'",
      // Inline styles for next/font CSS variables + theme boot; no Google CSS CDN.
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob:",
      // next/font self-hosts under /_next/static.
      "font-src 'self' data:",
      "connect-src 'self'",
      "frame-src 'self' https://accounts.google.com https://appleid.apple.com",
      "form-action 'self' https://accounts.google.com https://appleid.apple.com",
    ].join('; '),
  },
];

const staticCache = [
  { key: 'Cache-Control', value: 'public, max-age=604800, stale-while-revalidate=86400' },
];

const nextConfig: NextConfig = {
  serverExternalPackages: ['@electric-sql/pglite', 'pg', 'sharp'],
  transpilePackages: [],
  async headers() {
    return [
      {
        source: '/:path*',
        headers: securityHeaders,
      },
      { source: '/fonts/:path*', headers: staticCache },
      { source: '/brand-mark.png', headers: staticCache },
      { source: '/brand-mark-bg.png', headers: staticCache },
      { source: '/brand-mark-glasses.png', headers: staticCache },
      { source: '/favicon.png', headers: staticCache },
      { source: '/icon-192.png', headers: staticCache },
      { source: '/icon-512.png', headers: staticCache },
      { source: '/apple-touch-icon.png', headers: staticCache },
    ];
  },
};

export default nextConfig;
