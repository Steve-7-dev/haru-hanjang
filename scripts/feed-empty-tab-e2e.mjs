/**
 * Feed / explore / profile empty states + fixed bottom tab bar at 390×844.
 * Usage: BASE_URL=http://127.0.0.1:3000 node scripts/feed-empty-tab-e2e.mjs
 */
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const BASE = (process.env.BASE_URL || 'http://127.0.0.1:3000').replace(/\/$/, '');
const OUT =
  process.env.SHOT_DIR ||
  '/cursor/stores/bc-e0769883-5786-4e4f-acd3-f34f57583b26/media/feed-empty-tab';
const ARTIFACTS = '/opt/cursor/artifacts/feed-empty-tab';

fs.mkdirSync(OUT, { recursive: true });
fs.mkdirSync(ARTIFACTS, { recursive: true });

const results = [];

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

async function shot(page, name) {
  const file = `${name}.png`;
  const a = path.join(ARTIFACTS, file);
  const b = path.join(OUT, file);
  await page.screenshot({ path: a, fullPage: false });
  fs.copyFileSync(a, b);
  return b;
}

async function register(page) {
  const stamp = Date.now();
  const email = `empty_${stamp}@example.com`;
  const password = 'password12345';
  const nickname = `하루${String(stamp).slice(-6)}`;
  await page.goto(`${BASE}/register`, { waitUntil: 'networkidle' });
  await page.locator('input[placeholder="이메일"]').fill(email);
  await page.getByTestId('register-next').click();
  await page.getByTestId('register-password').fill(password);
  await page.getByTestId('register-password-confirm').fill(password);
  await page.getByTestId('register-next').click();
  await page.getByTestId('register-nickname').fill(nickname);
  await page.getByTestId('register-next').click();
  await page.waitForURL(/\/feed/, { timeout: 20000 });
  return { email, password, nickname };
}

function nearBottom(box, viewportHeight) {
  assert(box, 'missing floating dock box');
  const gap = viewportHeight - (box.y + box.height);
  assert(gap >= 8 && gap <= 28, `dock bottom gap ${gap} (expected floating inset)`);
  assert(box.y > viewportHeight * 0.7, `tab bar too high (y=${box.y})`);
  assert(box.height >= 44 && box.height <= 64, `dock height ${box.height}`);
  assert(box.width < 390 - 16, `dock should float inset, width=${box.width}`);
}

async function assertEmptyCentered(page, testId) {
  const empty = page.getByTestId(testId);
  await empty.waitFor({ state: 'visible', timeout: 15000 });
  const upload = page.getByTestId('empty-upload-btn');
  await upload.waitFor({ state: 'visible' });
  const box = await upload.boundingBox();
  assert(box, 'upload btn box');
  assert(box.width >= 88 && box.width <= 120, `upload btn width ${box.width}`);
  assert(box.height >= 88 && box.height <= 120, `upload btn height ${box.height}`);
  const emptyBox = await empty.boundingBox();
  assert(emptyBox, 'empty box');
  const mid = emptyBox.y + emptyBox.height / 2;
  const vh = page.viewportSize().height;
  // Empty block should occupy a substantial vertical band (not stuck under topbar).
  assert(emptyBox.height > vh * 0.35, `empty height too small ${emptyBox.height}`);
  assert(mid > vh * 0.28 && mid < vh * 0.72, `empty mid ${mid} not centered in ${vh}`);
}

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
});
const page = await context.newPage();

try {
  console.log('register fresh user (0 posts)');
  await register(page);
  results.push(['register', 'pass']);

  console.log('feed empty + tab bar');
  await page.goto(`${BASE}/feed`, { waitUntil: 'networkidle' });
  await assertEmptyCentered(page, 'feed-empty-state');
  const feedTitle = await page.locator('.empty-title').innerText();
  assert(feedTitle.includes('오늘의 한 장'), `feed title: ${feedTitle}`);
  const secondary = page.getByTestId('empty-secondary-link');
  assert((await secondary.innerText()).includes('탐색'), 'feed secondary explore');
  const tab = page.getByTestId('app-tab-bar');
  await tab.waitFor({ state: 'visible' });
  nearBottom(await tab.boundingBox(), 844);
  const uploadTab = page.getByTestId('tab-upload');
  assert(await uploadTab.isVisible(), 'center upload tab');
  await shot(page, '01-feed-empty');
  results.push(['feed-empty', 'pass']);

  console.log('explore empty + tab bar');
  await secondary.click();
  await page.waitForURL(/\/explore/, { timeout: 10000 });
  await assertEmptyCentered(page, 'explore-empty-state');
  nearBottom(await page.getByTestId('app-tab-bar').boundingBox(), 844);
  await shot(page, '02-explore-empty');
  results.push(['explore-empty', 'pass']);

  console.log('profile empty + tab bar');
  await page.goto(`${BASE}/profile`, { waitUntil: 'networkidle' });
  await page.getByTestId('profile-empty-state').waitFor({ state: 'visible', timeout: 15000 });
  const pUpload = page.getByTestId('empty-upload-btn');
  const pBox = await pUpload.boundingBox();
  assert(pBox && pBox.width >= 88 && pBox.width <= 120, 'profile upload size');
  nearBottom(await page.getByTestId('app-tab-bar').boundingBox(), 844);
  await shot(page, '03-profile-empty');
  results.push(['profile-empty', 'pass']);

  console.log('create shows fixed tab with +');
  await page.goto(`${BASE}/create`, { waitUntil: 'networkidle' });
  await page.getByTestId('app-tab-bar').waitFor({ state: 'visible', timeout: 15000 });
  nearBottom(await page.getByTestId('app-tab-bar').boundingBox(), 844);
  await shot(page, '04-create-tab');
  results.push(['create-tab', 'pass']);

  console.log('upload btn from feed empty navigates to create');
  await page.goto(`${BASE}/feed`, { waitUntil: 'networkidle' });
  await page.getByTestId('empty-upload-btn').click();
  await page.waitForURL(/\/create/, { timeout: 10000 });
  results.push(['empty-upload-nav', 'pass']);
} catch (err) {
  results.push(['fatal', String(err?.message || err)]);
  try {
    await shot(page, '99-fatal');
  } catch {
    /* ignore */
  }
  console.error(err);
  await browser.close();
  console.log(JSON.stringify({ results }, null, 2));
  process.exit(1);
}

await browser.close();
const passed = results.filter(([, s]) => s === 'pass').length;
const failed = results.length - passed;
console.log(JSON.stringify({ passed, failed, results, out: OUT }, null, 2));
if (failed) process.exit(1);
