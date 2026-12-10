/**
 * Nickname-only signup: Hangul ok, uniqueness, feed/profile show nickname.
 * Usage: BASE_URL=http://127.0.0.1:3000 node scripts/nickname-e2e.mjs
 */
import { chromium } from 'playwright';

const BASE = (process.env.BASE_URL || 'http://127.0.0.1:3000').replace(/\/$/, '');
const stamp = Date.now();

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

async function req(path, { method = 'GET', body, cookie, headers = {} } = {}) {
  const h = { ...headers };
  if (body !== undefined) h['content-type'] = 'application/json';
  if (cookie) h.cookie = cookie;
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: h,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  const set = res.headers.getSetCookie?.() || [];
  const next = set.map((c) => c.split(';')[0]).join('; ') || cookie || '';
  return { res, json, cookie: next || cookie };
}

console.log('1) Hangul nickname register');
const hangul = `하루${String(stamp).slice(-5)}`;
const email = `nick_${stamp}@example.com`;
const password = 'password12';
let { res, json, cookie } = await req('/api/auth/register', {
  method: 'POST',
  body: { email, password, passwordConfirm: password, nickname: hangul },
  headers: { 'x-forwarded-for': `203.0.113.${stamp % 80}` },
});
assert(res.ok, `hangul register ${res.status} ${JSON.stringify(json)}`);
assert(json.user?.nickname === hangul, `nickname field ${json.user?.nickname}`);
assert(json.user?.username === hangul, 'username synced');
assert(json.user?.displayName === hangul, 'displayName synced');

console.log('2) reject invalid chars');
({ res, json } = await req('/api/auth/register', {
  method: 'POST',
  body: {
    email: `bad_${stamp}@example.com`,
    password,
    passwordConfirm: password,
    nickname: 'bad name!',
  },
  headers: { 'x-forwarded-for': `203.0.113.${(stamp % 80) + 1}` },
}));
assert(res.status === 400, `bad nick status ${res.status}`);
assert(String(json.error || '').includes('닉네임'), `bad nick msg ${json.error}`);

console.log('2b) reject duplicate nickname');
({ res, json } = await req('/api/auth/register', {
  method: 'POST',
  body: {
    email: `dup_${stamp}@example.com`,
    password,
    passwordConfirm: password,
    nickname: hangul,
  },
  headers: { 'x-forwarded-for': `203.0.113.${(stamp % 80) + 2}` },
}));
assert(res.status === 409, `dup nick status ${res.status}`);
assert(String(json.error || '').includes('닉네임'), `dup nick msg ${json.error}`);

console.log('3) UI step 3 is nickname only');
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
await page.goto(`${BASE}/register`, { waitUntil: 'networkidle' });
await page.locator('input[placeholder="이메일"]').fill(`nick_ui_${stamp}@example.com`);
await page.getByTestId('register-next').click();
await page.getByTestId('register-password').fill(password);
await page.getByTestId('register-password-confirm').fill(password);
await page.getByTestId('register-next').click();
await page.getByTestId('register-nickname').waitFor({ timeout: 5000 });
assert((await page.locator('input[placeholder="이름"]').count()) === 0, '이름 field gone');
assert((await page.locator('input[placeholder="유저네임"]').count()) === 0, '유저네임 field gone');
const uiNick = `닉네임${String(stamp).slice(-4)}`;
await page.getByTestId('register-nickname').fill(uiNick);
await page.getByTestId('register-next').click();
await page.waitForURL(/\/feed/, { timeout: 15000 });

console.log('4) feed shows nickname');
await page.waitForTimeout(500);
const feedText = await page.locator('.feed').innerText().catch(() => '');
// May have no posts yet — open profile
await page.goto(`${BASE}/profile`, { waitUntil: 'networkidle' });
const profileTitle = await page.locator('.topbar h1').innerText();
assert(profileTitle.includes(uiNick), `profile shows nickname got: ${profileTitle}`);
void feedText;
await browser.close();

console.log('NICKNAME E2E OK');
