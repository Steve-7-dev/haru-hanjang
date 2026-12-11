/**
 * Live CSP + font asset checks for Steve typography.
 * Usage: BASE_URL=http://127.0.0.1:3000 node scripts/steve-typography-csp-e2e.mjs
 */
const BASE = (process.env.BASE_URL || 'http://127.0.0.1:3000').replace(/\/$/, '');

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

async function req(path) {
  const res = await fetch(`${BASE}${path}`);
  const text = await res.text();
  return { res, text, headers: res.headers };
}

console.log('1) CSP allows self-hosted fonts only');
{
  const home = await req('/login');
  assert(home.res.ok, `login ${home.res.status}`);
  const csp = home.headers.get('content-security-policy') || '';
  assert(csp.includes("font-src 'self'"), `font-src self: ${csp}`);
  assert(csp.includes("style-src 'self' 'unsafe-inline'"), 'style-src keeps unsafe-inline');
  assert(!csp.includes('fonts.googleapis.com'), 'no Google Fonts CSS host in CSP');
  assert(!csp.includes('fonts.gstatic.com'), 'no Google Fonts file host in CSP');
  assert(!/font-src[^;]*https:/.test(csp), 'font-src must not open arbitrary https');
}

console.log('2) HTML uses next/font variables / brand wordmark class hooks');
{
  const home = await req('/login');
  assert(
    home.text.includes('--font-sans') ||
      home.text.includes('NanumSquareRound') ||
      /class="[^"]*__variable_/.test(home.text) ||
      home.text.includes('brand-wordmark') ||
      home.text.includes('wordmark'),
    'login HTML should expose font variables or wordmark',
  );
  assert(!home.text.includes('Pretendard'), 'Pretendard must not appear in login HTML');
}

console.log('3) Public font files serve under font-src self');
{
  for (const path of [
    '/fonts/NanumSquareRoundR.woff2',
    '/fonts/NanumSquareRoundB.woff2',
    '/fonts/NanumSquareRoundEB.woff2',
    '/fonts/GrandHotel-Regular.woff2',
  ]) {
    const file = await req(path);
    assert(file.res.ok, `${path} ${file.res.status}`);
    const ct = (file.headers.get('content-type') || '').toLowerCase();
    assert(
      ct.includes('font') || ct.includes('woff') || ct.includes('octet-stream') || ct.includes('sfnt'),
      `${path} content-type ${ct}`,
    );
  }
}

console.log('steve-typography-csp-e2e: ok');
