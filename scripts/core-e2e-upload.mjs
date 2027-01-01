import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const BASE = process.env.BASE_URL || 'http://127.0.0.1:3000';
const OUT = process.env.SHOT_DIR || '/opt/cursor/artifacts/upload-redesign';
const ART = process.env.SHOT_DIR || '/opt/cursor/artifacts/upload-redesign';
fs.mkdirSync(path.join(OUT, 'audit-v2'), { recursive: true });
fs.mkdirSync(path.join(ART, 'audit-v2'), { recursive: true });
fs.mkdirSync(OUT, { recursive: true });
fs.mkdirSync(ART, { recursive: true });

async function register(page, suffix) {
  const email = `upload.e2e.${suffix}@example.com`;
  const password = 'TestPass123!';
  const nickname = `ue${suffix}`.slice(0, 20);
  await page.goto(`${BASE}/register`, { waitUntil: 'domcontentloaded' });
  await page.getByTestId('register-form').waitFor({ timeout: 15000 });
  await page.locator('input[placeholder="이메일"]').fill(email);
  await page.getByTestId('register-next').click();
  await page.getByTestId('register-password').waitFor({ timeout: 10000 });
  await page.getByTestId('register-password').fill(password);
  await page.getByTestId('register-password-confirm').fill(password);
  await page.getByTestId('register-next').click();
  await page.getByTestId('register-nickname').waitFor({ timeout: 10000 });
  await page.getByTestId('register-nickname').fill(nickname);
  await page.getByTestId('register-next').click();
  await page.waitForURL(/\/feed/, { timeout: 20000 });
  return { email, nickname };
}

async function shot(page, name) {
  const file = path.join(OUT, name);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  await page.screenshot({ path: file, fullPage: false });
  const artFile = path.join(ART, name);
  fs.mkdirSync(path.dirname(artFile), { recursive: true });
  fs.copyFileSync(file, artFile);
  return file;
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
const context = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  userAgent:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
});
const page = await context.newPage();
const suffix = Date.now().toString().slice(-8);

const results = [];
try {
  await register(page, suffix);
  results.push(['register', 'ok']);

  await page.goto(`${BASE}/create`, { waitUntil: 'networkidle' });
  await page.getByTestId('upload-pick-stage').waitFor({ timeout: 10000 });
  await shot(page, 'after-01-pick.png');
  results.push(['pick-stage', 'ok']);

  const jpegPath = path.join(ART, 'sample.jpg');
  const b64 = await page.evaluate(async () => {
    const canvas = document.createElement('canvas');
    canvas.width = 800;
    canvas.height = 1000;
    const ctx = canvas.getContext('2d');
    const g = ctx.createLinearGradient(0, 0, 800, 1000);
    g.addColorStop(0, '#f5c6d9');
    g.addColorStop(0.5, '#7fa9d4');
    g.addColorStop(1, '#c5e8ef');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 800, 1000);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 64px sans-serif';
    ctx.fillText('하루한장', 220, 480);
    return canvas.toDataURL('image/jpeg', 0.92).split(',')[1];
  });
  fs.writeFileSync(jpegPath, Buffer.from(b64, 'base64'));

  // Gallery input is the first hidden file input in pick stage
  await page.locator('[data-testid="upload-pick-stage"] input[type="file"]').first().setInputFiles(jpegPath);

  await page.getByTestId('upload-crop-stage').waitFor({ timeout: 10000 });
  await page.getByTestId('upload-crop-filter-original').click();
  await page.waitForTimeout(300);
  await shot(page, 'audit-v2/v2-02-crop-original.png');
  await page.getByTestId('upload-crop-filter-vivid').click();
  await page.waitForTimeout(200);
  await shot(page, 'after-02-crop.png');
  results.push(['crop-stage', 'ok']);

  await page.getByTestId('upload-next').click();
  await page.getByTestId('upload-edit-stage').waitFor({ timeout: 10000 });
  await page.getByTestId('upload-filter-strength').waitFor({ timeout: 5000 });
  await page.getByTestId('upload-adjust-contrast').waitFor();
  await page.waitForTimeout(250);
  await shot(page, 'audit-v2/v2-03-edit-adjust.png');
  await shot(page, 'after-03-edit.png');
  results.push(['edit-stage', 'ok']);

  await page.getByTestId('upload-next').click();
  await page.getByTestId('upload-caption-stage').waitFor({ timeout: 15000 });
  await page.getByLabel('오늘의 한 줄', { exact: true }).fill('E2E 오늘의 한 장');
  await page.getByTestId('upload-char-count').waitFor();
  await page.getByTestId('upload-bgm').waitFor();
  await page.getByTestId('upload-visibility').waitFor();
  await page.getByTestId('upload-advanced').locator('button').first().click();
  await page.waitForTimeout(200);
  await shot(page, 'audit-v2/v2-04-caption-advanced.png');
  await shot(page, 'after-04-caption.png');
  results.push(['caption-stage', 'ok']);

  await page.getByTestId('upload-next').click();
  await page.getByTestId('upload-share-confirm-dialog').waitFor({ timeout: 5000 });
  await page.getByTestId('upload-share-confirm').click();
  await page.getByTestId('upload-progress').waitFor({ timeout: 5000 }).catch(() => null);
  await page.getByTestId('upload-manage').waitFor({ timeout: 20000 });
  await page.waitForTimeout(400);
  await shot(page, 'after-05-shared.png');
  results.push(['share', 'ok']);

  await page.goto(`${BASE}/create`, { waitUntil: 'networkidle' });
  await page.getByTestId('upload-manage').waitFor({ timeout: 10000 });
  results.push(['one-per-day-manage', 'ok']);

  await page.goto(`${BASE}/feed`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(500);
  const feedHasImg = await page.locator('.post-img, img[src*="/api/media/"]').count();
  if (feedHasImg < 1) throw new Error('Feed missing uploaded post image');
  await shot(page, 'after-06-feed.png');
  results.push(['feed', 'ok']);

  console.log(JSON.stringify({ ok: true, results, out: OUT }, null, 2));
} catch (err) {
  await shot(page, 'after-99-error.png').catch(() => null);
  console.error(JSON.stringify({ ok: false, results, error: String(err) }, null, 2));
  process.exitCode = 1;
} finally {
  await browser.close();
}
