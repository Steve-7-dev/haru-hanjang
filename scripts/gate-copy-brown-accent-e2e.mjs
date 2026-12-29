/**
 * Feed gate copy for viewers without today's record + brown accent in both themes.
 * Usage: E2E_SEED=1 npm run start
 *        BASE_URL=http://127.0.0.1:3000 node scripts/gate-copy-brown-accent-e2e.mjs
 */
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const BASE = (process.env.BASE_URL || 'http://127.0.0.1:3000').replace(/\/$/, '');
const OUT = process.env.SHOT_DIR || '/opt/cursor/artifacts/gate-brown-accent';
const stamp = Date.now();
fs.mkdirSync(OUT, { recursive: true });

const TITLE = '오늘의 하루를 기록해 보세요.';
const COPY = '내 하루를 기록해야 다른 사람의 기록을 볼 수 있어요.';
const CTA = '오늘의 하루 기록하기';

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

/** Fetches from inside the page: context.request drops Secure session cookies over http. */
async function api(page, pathname, body) {
  const { status, json } = await page.evaluate(
    async ([url, payload]) => {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      });
      return { status: res.status, json: await res.json() };
    },
    [pathname, body],
  );
  assert(status < 300, `POST ${pathname} ${status} ${JSON.stringify(json)}`);
  return json;
}

async function newUser(browser, tag, ip) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    locale: 'ko-KR',
    extraHTTPHeaders: { 'x-forwarded-for': `203.0.113.${ip}` },
  });
  const page = await context.newPage();
  await page.goto(`${BASE}/login`, { waitUntil: 'networkidle' });
  const { user } = await api(page, '/api/auth/register', {
    email: `gate_${tag}_${stamp}@example.com`,
    password: 'password12345',
    passwordConfirm: 'password12345',
    nickname: `${tag}${String(stamp).slice(-6)}`,
  });
  return { page, user };
}

/** Red > green > blue is what separates the brown ramp from the old blue one. */
function assertBrown(label, color) {
  const [r, g, b] = color.match(/[\d.]+/g).map(Number);
  assert(r > g && g > b, `${label} is not brown: ${color}`);
}

async function resolvedColors(page, tokens) {
  return page.evaluate((names) => {
    const probe = document.createElement('i');
    document.body.append(probe);
    const out = names.map((name) => {
      probe.style.color = `var(${name})`;
      return [name, getComputedStyle(probe).color];
    });
    probe.remove();
    return out;
  }, tokens);
}

const ACCENT_TOKENS = [
  '--primary',
  '--primary-fill',
  '--primary-ring',
  '--primary-disabled',
  '--primary-soft',
  '--btn-primary-from',
  '--btn-primary-to',
  '--btn-primary-disabled',
  '--btn-secondary-border',
  '--btn-secondary-bg',
  '--chip-active-bg',
  '--accent-a',
  '--pastel-a',
  '--pastel-b',
];

const browser = await chromium.launch({ headless: true });
try {
  const friend = await newUser(browser, '친구', 31);
  await api(friend.page, '/api/e2e/seed-lookback', { days: 20 });

  const viewer = await newUser(browser, '하루', 32);
  await api(viewer.page, '/api/follows', { userId: friend.user.id });
  const { page } = viewer;
  const shot = (name) => page.screenshot({ path: path.join(OUT, `${name}.png`) });

  console.log('1) no record today: exact gate copy, friend post stays hidden');
  await page.goto(`${BASE}/feed`, { waitUntil: 'networkidle' });
  const gate = page.getByTestId('feed-lock-gate');
  await gate.waitFor();
  assert((await gate.locator('> *').first().innerText()) === TITLE, 'title must be the first line');
  assert((await page.getByTestId('feed-lock-title').innerText()) === TITLE, 'gate title');
  assert((await page.getByTestId('feed-lock-copy').innerText()) === COPY, 'gate copy');
  const cta = page.getByTestId('feed-lock-cta');
  assert((await cta.innerText()) === CTA, 'gate CTA');
  assert((await page.getByTestId('feed-locked-card').count()) === 1, 'friend post is a locked card');
  assert((await page.locator('.post-img').count()) === 0, 'friend photo must not render');
  await shot('01-gate-dark');

  console.log('2) accent tokens are brown in both themes');
  for (const theme of ['dark', 'light']) {
    await page.evaluate((t) => localStorage.setItem('haru-theme', t), theme);
    await page.reload({ waitUntil: 'networkidle' });
    await gate.waitFor();
    for (const [name, color] of await resolvedColors(page, ACCENT_TOKENS)) {
      assertBrown(`${theme} ${name}`, color);
    }
    if (theme === 'light') await shot('02-gate-light');
  }
  await page.evaluate(() => localStorage.setItem('haru-theme', 'dark'));

  console.log('3) CTA opens the composer');
  await page.reload({ waitUntil: 'networkidle' });
  await cta.click();
  await page.waitForURL(/\/create/);

  console.log('4) saved but unconfirmed: gate still points at confirming');
  await api(viewer.page, '/api/e2e/seed-lookback', { days: 1, confirm: false });
  await page.goto(`${BASE}/feed`, { waitUntil: 'networkidle' });
  assert((await cta.innerText()) === '오늘 사진 확정하기', 'draft CTA');

  console.log('5) confirmed: gate is gone and friend post is visible');
  await api(viewer.page, '/api/posts/today/confirm', {});
  await page.goto(`${BASE}/feed`, { waitUntil: 'networkidle' });
  await page.getByTestId('feed-end-card').waitFor();
  assert((await gate.count()) === 0, 'gate must disappear after confirming');
  assert((await page.locator('.post-card').count()) === 2, 'own and friend posts visible');

  console.log('GATE COPY + BROWN ACCENT E2E OK');
} finally {
  await browser.close();
}
