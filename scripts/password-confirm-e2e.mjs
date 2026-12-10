/**
 * Password confirm on register step 2 + server reject on mismatch.
 * Usage: BASE_URL=http://127.0.0.1:3000 node scripts/password-confirm-e2e.mjs
 */
import { chromium } from 'playwright';

const BASE = (process.env.BASE_URL || 'http://127.0.0.1:3000').replace(/\/$/, '');
const stamp = Date.now();
const MISMATCH = '비밀번호가 일치하지 않아요.';

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

async function req(path, { method = 'GET', body, headers = {} } = {}) {
  const h = { ...headers, 'content-type': 'application/json' };
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: h,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  return { res, json };
}

console.log('1) server rejects missing/mismatched passwordConfirm');
{
  const bad = await req('/api/auth/register', {
    method: 'POST',
    body: {
      email: `pc_miss_${stamp}@example.com`,
      password: 'password12',
      username: `pcm${String(stamp).slice(-7)}`,
      displayName: 'Miss',
    },
    headers: { 'x-forwarded-for': `198.51.100.${stamp % 50}` },
  });
  assert(bad.res.status === 400, `missing confirm status ${bad.res.status}`);
  assert(bad.json.error === MISMATCH, `missing confirm msg ${bad.json.error}`);

  const mismatch = await req('/api/auth/register', {
    method: 'POST',
    body: {
      email: `pc_mm_${stamp}@example.com`,
      password: 'password12',
      passwordConfirm: 'password99',
      username: `pcx${String(stamp).slice(-7)}`,
      displayName: 'Mismatch',
    },
    headers: { 'x-forwarded-for': `198.51.100.${(stamp % 50) + 1}` },
  });
  assert(mismatch.res.status === 400, `mismatch status ${mismatch.res.status}`);
  assert(mismatch.json.error === MISMATCH, `mismatch msg ${mismatch.json.error}`);
}

console.log('2) UI blocks Next on step 2 when confirm differs');
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
await page.goto(`${BASE}/register`, { waitUntil: 'networkidle' });
await page.locator('input[placeholder="이메일"]').fill(`pc_ui_${stamp}@example.com`);
await page.getByTestId('register-next').click();
await page.getByTestId('register-password').fill('password12');
await page.getByTestId('register-password-confirm').fill('password99');
await page.getByTestId('register-next').click();
const err = await page.getByTestId('register-error').innerText();
assert(err === MISMATCH, `ui mismatch got: ${err}`);
const stillStep2 = await page.getByTestId('register-password-confirm').count();
assert(stillStep2 === 1, 'should stay on step 2');

console.log('3) matching confirm advances to step 3 and completes signup');
await page.getByTestId('register-password-confirm').fill('password12');
await page.getByTestId('register-next').click();
await page.locator('input[placeholder="유저네임"]').waitFor({ timeout: 5000 });
await page.locator('input[placeholder="유저네임"]').fill(`pcu${String(stamp).slice(-7)}`);
await page.locator('input[placeholder="이름"]').fill('Confirm OK');
await page.getByTestId('register-next').click();
await page.waitForURL(/\/feed/, { timeout: 15000 });
await browser.close();

console.log('PASSWORD CONFIRM E2E OK');
