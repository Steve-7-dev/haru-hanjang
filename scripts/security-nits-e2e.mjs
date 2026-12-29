/**
 * Security nits: register enumeration, register/upload 429, oauth_error allowlist.
 * Usage: BASE_URL=http://127.0.0.1:3000 node scripts/security-nits-e2e.mjs
 */
import { chromium } from 'playwright';

const BASE = process.env.BASE_URL || 'http://127.0.0.1:3000';
const stamp = Date.now();
const CONFLICT = '가입할 수 없어요. 다른 이메일이나 닉네임으로 시도해 주세요.';
const RATE = '시도가 너무 많아요. 잠시 후 다시 시도해 주세요.';

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

function tinyPng() {
  return Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
    'base64',
  );
}

async function req(path, { method = 'GET', body, cookie, form, headers = {} } = {}) {
  const h = { ...headers };
  let payload;
  if (form) {
    payload = form;
  } else if (body !== undefined) {
    h['content-type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  if (cookie) h.cookie = cookie;
  const res = await fetch(`${BASE}${path}`, { method, headers: h, body: payload });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    /* non-json */
  }
  const set = res.headers.getSetCookie?.() || [];
  const nextCookie =
    set.map((c) => c.split(';')[0]).join('; ') ||
    cookie ||
    '';
  return { res, json, text, cookie: nextCookie || cookie };
}

console.log('1) register baseline');
const email = `nits_${stamp}@example.com`;
const nickname = `nits${String(stamp).slice(-8)}`;
const password = 'password12';
let { res, json, cookie } = await req('/api/auth/register', {
  method: 'POST',
  body: { email, password, passwordConfirm: password, nickname },
});
assert(res.ok, `register ${res.status} ${JSON.stringify(json)}`);

console.log('2) email collision → generic 409');
({ res, json } = await req('/api/auth/register', {
  method: 'POST',
  body: {
    email,
    password,
    passwordConfirm: password,
    nickname: `other${String(stamp).slice(-6)}`,
  },
  headers: { 'x-forwarded-for': `203.0.113.${(stamp % 50) + 1}` },
}));
assert(res.status === 409, `email conflict status ${res.status}`);
assert(json?.error === CONFLICT, `email conflict msg: ${json?.error}`);
const emailConflict = { status: res.status, error: json.error };

console.log('3) nickname collision → same status + message');
({ res, json } = await req('/api/auth/register', {
  method: 'POST',
  body: {
    email: `other_${stamp}@example.com`,
    password,
    passwordConfirm: password,
    nickname,
  },
  headers: { 'x-forwarded-for': `203.0.113.${(stamp % 50) + 2}` },
}));
assert(res.status === 409, `nickname conflict status ${res.status}`);
assert(json?.error === CONFLICT, `nickname conflict msg: ${json?.error}`);
assert(
  res.status === emailConflict.status && json.error === emailConflict.error,
  'conflict responses must match',
);

console.log('4) register rate limit (expect 429)');
let reg429 = false;
const floodIp = `198.51.100.${stamp % 200}`;
for (let i = 0; i < 12; i++) {
  const r = await req('/api/auth/register', {
    method: 'POST',
    body: {
      email: `flood_${stamp}_${i}@example.com`,
      password,
      passwordConfirm: password,
      nickname: `flood${String(stamp).slice(-5)}${i}`,
    },
    headers: { 'x-forwarded-for': floodIp },
  });
  if (r.res.status === 429) {
    reg429 = true;
    assert(r.json?.error === RATE, `register 429 msg: ${r.json?.error}`);
    break;
  }
}
assert(reg429, 'expected register 429 under rapid signups from one IP');

console.log('5) upload re-post rate limit (expect 429)');
function formWithPng(caption) {
  const form = new FormData();
  form.append('caption', caption);
  form.append('image', new Blob([tinyPng()], { type: 'image/png' }), 'x.png');
  return form;
}
let up429 = false;
for (let i = 0; i < 15; i++) {
  const r = await req('/api/posts/today', {
    method: 'POST',
    form: formWithPng(`nits ${i}`),
    cookie,
  });
  if (r.res.status === 429) {
    up429 = true;
    assert(r.json?.error === RATE, `upload 429 msg: ${r.json?.error}`);
    break;
  }
  assert(r.res.ok || r.res.status === 201, `upload ${i} ${r.res.status} ${JSON.stringify(r.json)}`);
}
assert(up429, 'expected upload 429 under rapid replacements');

console.log('6) login 429 still works');
let login429 = false;
for (let i = 0; i < 25; i++) {
  const r = await req('/api/auth/login', {
    method: 'POST',
    body: { email: `rl_nits_${stamp}@example.com`, password: 'wrong-password-xx' },
  });
  if (r.res.status === 429) {
    login429 = true;
    break;
  }
}
assert(login429, 'expected login 429 under rapid failures');

console.log('7) oauth_error allowlist on login page');
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
const evil = '<img src=x onerror=alert(1)>not-a-code';
await page.goto(`${BASE}/login?oauth_error=${encodeURIComponent(evil)}`, {
  waitUntil: 'networkidle',
});
const errText = await page.locator('.auth-error').innerText();
assert(errText.includes('로그인에 실패'), `fallback oauth msg got: ${errText}`);
assert(!errText.includes('onerror'), 'must not render raw oauth_error');
// Next echoes searchParams as \u003c-escaped script data, so check for a live element, not the substring.
assert((await page.locator('[onerror]').count()) === 0, 'must not inject oauth_error HTML');

await page.goto(`${BASE}/login?oauth_error=cancelled`, { waitUntil: 'networkidle' });
const cancelled = await page.locator('.auth-error').innerText();
assert(cancelled.includes('취소'), `cancelled map got: ${cancelled}`);
await browser.close();

console.log('SECURITY NITS E2E OK');
