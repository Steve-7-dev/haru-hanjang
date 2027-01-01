/**
 * Floating glass dock + username/handle surfaces + feed action alignment.
 * Usage: BASE_URL=http://127.0.0.1:3000 node scripts/glass-dock-username-e2e.mjs
 */
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { readFileSync } from 'node:fs';

const BASE = (process.env.BASE_URL || 'http://127.0.0.1:3000').replace(/\/$/, '');
const OUT =
  process.env.SHOT_DIR ||
  '/cursor/stores/bc-e0769883-5786-4e4f-acd3-f34f57583b26/media/glass-dock-username';
const ARTIFACTS = '/opt/cursor/artifacts/glass-dock-username';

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
  const email = `glass_${stamp}@example.com`;
  const password = 'password12345';
  const nickname = `핸들${String(stamp).slice(-6)}`;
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

function assertFloatingDock(box, viewportHeight = 844) {
  assert(box, 'missing dock');
  const gap = viewportHeight - (box.y + box.height);
  assert(gap >= 8 && gap <= 28, `floating gap ${gap}`);
  assert(box.width < 390 - 16, `dock full-bleed width ${box.width}`);
  assert(box.height >= 44 && box.height <= 64, `dock height ${box.height}`);
}

async function makeJpeg(page, jpegPath) {
  const b64 = await page.evaluate(async () => {
    const canvas = document.createElement('canvas');
    canvas.width = 640;
    canvas.height = 640;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#7fa9d4';
    ctx.fillRect(0, 0, 640, 640);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 48px sans-serif';
    ctx.fillText('하루', 260, 330);
    return canvas.toDataURL('image/jpeg', 0.9).split(',')[1];
  });
  fs.writeFileSync(jpegPath, Buffer.from(b64, 'base64'));
}

const css = readFileSync(new URL('../styles/globals.css', import.meta.url), 'utf8');
assert(css.includes('border-radius: 9999px'), 'dock pill radius');
assert(css.includes('backdrop-filter: blur(22px) saturate(180%)'), 'glass blur+saturate');
assert(/\.post-actions\s*\{[^}]*align-items:\s*center/s.test(css), 'post-actions align-items');
results.push(['css-glass-dock', 'pass']);

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
});
const page = await context.newPage();

try {
  const { nickname } = await register(page);
  results.push(['register', 'pass']);

  await page.goto(`${BASE}/feed`, { waitUntil: 'networkidle' });
  const dock = page.getByTestId('app-tab-bar');
  await dock.waitFor({ state: 'visible' });
  assertFloatingDock(await dock.boundingBox());

  for (const [id, label] of [
    ['tab-feed', '홈'],
    ['tab-explore', '탐색'],
    ['tab-upload', '업로드'],
    ['tab-profile', '프로필'],
  ]) {
    const tab = page.getByTestId(id);
    assert((await tab.getAttribute('aria-label')) === label, `${id} aria-label`);
    const text = (await tab.innerText()).trim();
    assert(text === '', `${id} should be icon-only, got "${text}"`);
  }

  assert(
    await page.getByTestId('tab-feed').evaluate((el) => el.classList.contains('active')),
    'feed active pill',
  );
  await shot(page, '01-feed-glass-dock');
  results.push(['floating-icon-dock', 'pass']);

  await page.goto(`${BASE}/profile`, { waitUntil: 'networkidle' });
  const profileHandle = await page.getByTestId('profile-handle').innerText();
  assert(profileHandle.includes(nickname), `profile handle ${profileHandle}`);
  assertFloatingDock(await page.getByTestId('app-tab-bar').boundingBox());
  const me = await page.evaluate(async () => {
    const res = await fetch('/api/auth/me');
    return res.json();
  });
  const username = me?.user?.username || nickname;
  assert(profileHandle.includes(username), `profile username ${username}`);
  await shot(page, '02-profile-handle');
  results.push(['profile-handle', 'pass']);

  // Upload one photo to exercise feed/comment handle + action alignment.
  await page.goto(`${BASE}/create`, { waitUntil: 'networkidle' });
  await page.getByTestId('upload-pick-stage').waitFor({ timeout: 10000 });
  const jpegPath = path.join(ARTIFACTS, 'sample.jpg');
  await makeJpeg(page, jpegPath);
  await page.locator('[data-testid="upload-pick-stage"] input[type="file"]').first().setInputFiles(jpegPath);
  await page.getByTestId('upload-crop-stage').waitFor({ timeout: 10000 });
  await page.getByTestId('upload-next').click();
  await page.getByTestId('upload-edit-stage').waitFor({ timeout: 10000 });
  await page.getByTestId('upload-next').click();
  await page.getByTestId('upload-caption-stage').waitFor({ timeout: 15000 });
  await page.getByLabel('오늘의 한 줄', { exact: true }).fill('glass handle check');
  await page.getByTestId('upload-next').click();
  await page.getByTestId('upload-share-confirm-dialog').waitFor({ timeout: 5000 });
  await page.getByTestId('upload-share-confirm').click();
  await page.getByTestId('upload-manage').waitFor({ timeout: 20000 });
  await page.goto(`${BASE}/feed`, { waitUntil: 'networkidle' });

  await page.getByTestId('feed-author-handle').first().waitFor({ timeout: 15000 });
  const authorText = await page.getByTestId('feed-author-handle').first().innerText();
  assert(authorText.includes(username), `feed author ${authorText}`);
  const captionHandle = await page.getByTestId('feed-caption-handle').first().innerText();
  assert(captionHandle.includes(username), `caption handle ${captionHandle}`);

  const actions = page.getByTestId('feed-post-actions').first();
  const likeBox = await actions.locator('button').first().boundingBox();
  const commentBox = await actions.locator('a.post-actions-link').first().boundingBox();
  assert(likeBox && commentBox, 'action boxes');
  assert(
    Math.abs(likeBox.height - commentBox.height) <= 2,
    `action height mismatch ${likeBox.height} vs ${commentBox.height}`,
  );
  assert(
    Math.abs(likeBox.y + likeBox.height / 2 - (commentBox.y + commentBox.height / 2)) <= 2,
    'action vertical centers diverge',
  );
  await shot(page, '03-feed-actions-handle');
  results.push(['feed-handle-actions', 'pass']);

  await actions.locator('a.post-actions-link').first().click();
  await page.waitForURL(/\/comments\//, { timeout: 10000 });
  await page.locator('input[placeholder="댓글 달기…"]').fill('hi');
  await page.getByRole('button', { name: '게시' }).click();
  await page.getByTestId('comment-author-handle').first().waitFor({ timeout: 10000 });
  assert(
    (await page.getByTestId('comment-author-handle').first().innerText()).includes(username),
    'comment author handle',
  );
  await shot(page, '04-comment-handle');
  results.push(['comment-handle', 'pass']);

  await page.goto(`${BASE}/explore`, { waitUntil: 'networkidle' });
  const exploreLink = page.locator('[data-testid="explore-grid"] a').first();
  if (await exploreLink.count()) {
    const aria = await exploreLink.getAttribute('aria-label');
    assert(aria && aria.includes(username), `explore aria ${aria}`);
  }
  results.push(['explore-handle', 'pass']);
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
