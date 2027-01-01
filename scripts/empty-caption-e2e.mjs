/**
 * Empty 오늘의 한 줄 / caption can be saved and published.
 * Usage: E2E_SEED=1 npm run start
 *        BASE_URL=http://127.0.0.1:3000 node scripts/empty-caption-e2e.mjs
 */
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const BASE = (process.env.BASE_URL || 'http://127.0.0.1:3000').replace(/\/$/, '');
const OUT = process.env.SHOT_DIR || '/opt/cursor/artifacts/create-lookback-polish';
const STORE =
  process.env.STORE_SHOT_DIR ||
  '/cursor/stores/bc-e0769883-5786-4e4f-acd3-f34f57583b26/media/create-lookback-polish';
const VIEWPORT = { width: 390, height: 844 };
const stamp = Date.now();
fs.mkdirSync(OUT, { recursive: true });
fs.mkdirSync(STORE, { recursive: true });

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

async function shot(page, name) {
  const file = path.join(OUT, name);
  await page.screenshot({ path: file, fullPage: false });
  fs.copyFileSync(file, path.join(STORE, name));
}

async function setTheme(page, theme) {
  await page.evaluate((next) => {
    localStorage.setItem('haru-theme', next);
    document.documentElement.setAttribute('data-theme', next);
    document.documentElement.style.colorScheme = next;
  }, theme);
  await page.waitForTimeout(200);
}

async function makeJpeg(page, filePath) {
  const b64 = await page.evaluate(async () => {
    const canvas = document.createElement('canvas');
    canvas.width = 800;
    canvas.height = 1000;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#7fa9d4';
    ctx.fillRect(0, 0, 800, 1000);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 64px sans-serif';
    ctx.fillText('하루', 320, 520);
    return canvas.toDataURL('image/jpeg', 0.9).split(',')[1];
  });
  fs.writeFileSync(filePath, Buffer.from(b64, 'base64'));
}

const chromePath =
  process.env.CHROME_PATH ||
  ['/usr/bin/google-chrome-stable', '/usr/bin/google-chrome', '/usr/local/bin/google-chrome'].find((candidate) =>
    fs.existsSync(candidate),
  );

const browser = await chromium.launch({
  headless: true,
  executablePath: chromePath || undefined,
});

try {
  const context = await browser.newContext({
    viewport: VIEWPORT,
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    locale: 'ko-KR',
    extraHTTPHeaders: { 'x-forwarded-for': `203.0.113.${(stamp % 180) + 40}` },
  });
  const page = await context.newPage();
  const nickname = `빈${String(stamp).slice(-4)}`;
  const jpegPath = path.join(OUT, 'empty-caption-sample.jpg');

  await page.goto(`${BASE}/register`, { waitUntil: 'networkidle' });
  await page.getByTestId('register-form').waitFor();
  await page.locator('input[placeholder="이메일"]').fill(`emptycap_${stamp}@example.com`);
  await page.getByTestId('register-next').click();
  await page.getByTestId('register-password').fill('password12345');
  await page.getByTestId('register-password-confirm').fill('password12345');
  await page.getByTestId('register-next').click();
  await page.getByTestId('register-nickname').fill(nickname);
  await page.getByTestId('register-next').click();
  await page.waitForURL(/\/feed/, { timeout: 20000 });

  await makeJpeg(page, jpegPath);
  await page.goto(`${BASE}/create`, { waitUntil: 'networkidle' });
  await page.getByTestId('upload-pick-stage').waitFor({ timeout: 10000 });
  await page.locator('[data-testid="upload-pick-stage"] input[type="file"]').first().setInputFiles(jpegPath);
  await page.getByTestId('upload-crop-stage').waitFor({ timeout: 10000 });
  await page.getByTestId('upload-next').click();
  await page.getByTestId('upload-edit-stage').waitFor({ timeout: 10000 });
  await page.getByTestId('upload-next').click();
  await page.getByTestId('upload-caption-stage').waitFor({ timeout: 15000 });
  assert((await page.getByLabel('오늘의 한 줄', { exact: true }).inputValue()) === '', 'caption starts empty');
  await page.getByTestId('upload-next').click();
  await page.getByTestId('upload-share-confirm-dialog').waitFor({ timeout: 5000 });
  await page.getByTestId('upload-share-confirm').click();
  await page.getByTestId('upload-manage').waitFor({ timeout: 20000 });

  const saved = await page.evaluate(async () => (await fetch('/api/posts/today')).json());
  assert(saved?.post, 'saved post');
  assert((saved.post.caption || '') === '', `saved caption ${JSON.stringify(saved.post.caption)}`);
  assert(!saved.post.confirmed, 'saved post still unconfirmed');

  await page.getByRole('button', { name: '오늘의 사진 확정' }).click();
  await page.getByTestId('upload-day-confirm-dialog').waitFor({ timeout: 5000 });
  await page.getByRole('button', { name: '확정하기' }).click();
  await page.getByTestId('upload-day-confirm-dialog').waitFor({ state: 'detached', timeout: 10000 });
  await page.getByTestId('confirm-reveal').waitFor({ timeout: 5000 }).catch(() => null);
  await page.getByTestId('confirm-reveal').waitFor({ state: 'detached', timeout: 5000 }).catch(() => null);
  const published = await page.evaluate(async () => (await fetch('/api/posts/today')).json());
  assert(published?.post?.confirmed || published?.locked, `publish ${JSON.stringify(published)}`);
  assert((published.post?.caption || '') === '', `published caption ${JSON.stringify(published.post?.caption)}`);

  await page.goto(`${BASE}/feed`, { waitUntil: 'networkidle' });
  await page.getByTestId('feed-author-handle').first().waitFor({ timeout: 15000 });
  const feedState = await page.evaluate(() => ({
    captionBlocks: document.querySelectorAll('.post-card .caption').length,
    captionText: document.querySelector('.post-card .caption')?.textContent || '',
    cards: document.querySelectorAll('.post-card').length,
    images: document.querySelectorAll('.post-card img, .post-card video').length,
  }));
  assert(feedState.cards >= 1, 'feed has post');
  assert(feedState.images >= 1, 'feed has media');
  assert(feedState.captionBlocks === 0, `empty caption area hidden ${JSON.stringify(feedState)}`);
  await setTheme(page, 'dark');
  await shot(page, 'dark-feed-empty-caption.png');
  await setTheme(page, 'light');
  await shot(page, 'light-feed-empty-caption.png');
  await setTheme(page, 'dark');

  const postId = published.post.id;
  await page.goto(`${BASE}/comments/${postId}`, { waitUntil: 'networkidle' });
  await page.getByRole('heading', { name: '댓글' }).waitFor({ timeout: 10000 });
  assert((await page.locator('.auth-error').count()) === 0, 'comments page has no error');

  await page.goto(`${BASE}/profile`, { waitUntil: 'networkidle' });
  await page.getByTestId('profile-calendar').waitFor({ timeout: 10000 });
  await page.getByTestId('calendar-day-shot').first().waitFor({ timeout: 10000 });
  assert((await page.getByTestId('calendar-day-thumb').count()) >= 1, 'profile calendar shows empty-caption photo');

  await page.goto(`${BASE}/lookback`, { waitUntil: 'networkidle' });
  await page.getByTestId('lookback-caption').waitFor({ timeout: 15000 });
  const memories = await page.evaluate(() => {
    const caption = document.querySelector('[data-testid="lookback-caption"]');
    const text = caption?.textContent?.trim() || '';
    const box = caption?.getBoundingClientRect();
    return {
      text,
      height: box?.height || 0,
      width: box?.width || 0,
    };
  });
  assert(memories.text.length > 0, `memories subtitle ${JSON.stringify(memories)}`);
  assert(!/그날의 한 장|오늘의 한 줄 없음/.test(memories.text), `memories fallback ${memories.text}`);
  assert(memories.height >= 20 && memories.width >= 100, `memories caption layout ${JSON.stringify(memories)}`);

  console.log('EMPTY CAPTION E2E OK');
} finally {
  await browser.close();
}
