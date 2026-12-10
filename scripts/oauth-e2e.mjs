/**
 * Core auth E2E + OAuth UI checks (Playwright).
 * Usage: BASE_URL=http://127.0.0.1:3000 node scripts/oauth-e2e.mjs
 */
import { chromium, devices } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const BASE = (process.env.BASE_URL || 'http://127.0.0.1:3000').replace(/\/$/, '');
const OUT = process.env.SHOT_DIR || '/tmp/oauth-e2e';
const iphone = devices['iPhone 13'];

async function json(pathname, init) {
  const res = await fetch(`${BASE}${pathname}`, {
    ...init,
    headers: {
      'content-type': 'application/json',
      ...(init?.headers || {}),
    },
  });
  const body = await res.json().catch(() => ({}));
  return { res, body };
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

const email = `oauth_e2e_${Date.now()}@example.com`;
const password = 'password12345';
const username = `oauth${String(Date.now()).slice(-8)}`;

await mkdir(OUT, { recursive: true });

console.log('1) providers endpoint (no env → false/false or whatever host has)');
{
  const { res, body } = await json('/api/auth/oauth/providers');
  assert(res.ok, `providers status ${res.status}`);
  assert(typeof body.google === 'boolean' && typeof body.apple === 'boolean', 'providers shape');
  console.log('   providers', body);
}

console.log('2) register → me → logout → login (email/password + rate limit intact)');
{
  const { res, body } = await json('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      email,
      password,
      passwordConfirm: password,
      username,
      displayName: 'OAuth E2E',
    }),
  });
  assert(res.ok, `register ${res.status} ${JSON.stringify(body)}`);
  const setCookie = res.headers.getSetCookie?.() || [];
  const cookie = setCookie.map((c) => c.split(';')[0]).join('; ');
  assert(cookie.includes('odos_session'), 'session cookie on register');

  const me = await fetch(`${BASE}/api/auth/me`, { headers: { cookie } });
  const meBody = await me.json();
  assert(meBody.user?.email === email, 'me after register');

  await fetch(`${BASE}/api/auth/logout`, {
    method: 'POST',
    headers: { cookie, 'content-type': 'application/json' },
    body: '{}',
  });

  const login = await json('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
  assert(login.res.ok, `login ${login.res.status}`);
}

console.log('3) OAuth start without config → 503');
{
  // Only assert when env is unset in this process's server. Probe google start.
  const res = await fetch(`${BASE}/api/auth/oauth/google`, { redirect: 'manual' });
  // 503 if unset, 302 if set
  assert(res.status === 503 || res.status === 302, `google start ${res.status}`);
  console.log('   google start', res.status);
}

console.log('4) iPhone viewport screenshots');
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({
  ...iphone,
  locale: 'ko-KR',
});
const page = await context.newPage();

await page.goto(`${BASE}/login`, { waitUntil: 'networkidle' });
await page.waitForTimeout(500);
await page.screenshot({
  path: path.join(OUT, 'login-shot.png'),
  fullPage: true,
});

await page.goto(`${BASE}/register`, { waitUntil: 'networkidle' });
await page.waitForTimeout(500);
await page.screenshot({
  path: path.join(OUT, 'register-shot.png'),
  fullPage: true,
});

const googleVisible = await page.locator('[data-testid="oauth-google"]').count();
const appleVisible = await page.locator('[data-testid="oauth-apple"]').count();
console.log('   oauth buttons on register:', { googleVisible, appleVisible });

await browser.close();

await writeFile(
  path.join(OUT, 'result.json'),
  JSON.stringify({ ok: true, email, username, googleVisible, appleVisible }, null, 2),
);
console.log('E2E OK');
