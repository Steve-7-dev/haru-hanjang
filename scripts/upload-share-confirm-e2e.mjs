import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const BASE = process.env.BASE_URL || 'http://127.0.0.1:3000';
const ART = '/opt/cursor/artifacts/upload-share-confirm';
fs.mkdirSync(ART, { recursive: true });

async function register(page, suffix) {
  const email = `share.confirm.${suffix}@example.com`;
  const password = 'TestPass123!';
  const nickname = `sc${suffix}`.slice(0, 20);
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

async function makeJpeg(page, filePath) {
  const b64 = await page.evaluate(async () => {
    const canvas = document.createElement('canvas');
    canvas.width = 640;
    canvas.height = 640;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#7fa9d4';
    ctx.fillRect(0, 0, 640, 640);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 48px sans-serif';
    ctx.fillText('confirm', 200, 330);
    return canvas.toDataURL('image/jpeg', 0.9).split(',')[1];
  });
  fs.writeFileSync(filePath, Buffer.from(b64, 'base64'));
}

async function reachCaption(page, jpegPath) {
  await page.goto(`${BASE}/create`, { waitUntil: 'networkidle' });
  await page.getByTestId('upload-pick-stage').waitFor({ timeout: 10000 });
  await page.locator('[data-testid="upload-pick-stage"] input[type="file"]').first().setInputFiles(jpegPath);
  await page.getByTestId('upload-crop-stage').waitFor({ timeout: 10000 });
  await page.getByTestId('upload-next').click();
  await page.getByTestId('upload-edit-stage').waitFor({ timeout: 10000 });
  await page.getByTestId('upload-next').click();
  await page.getByTestId('upload-caption-stage').waitFor({ timeout: 15000 });
  await page.getByLabel('오늘의 한 줄', { exact: true }).fill('저장 확인 모달 E2E');
}

const browser = await chromium.launch({ headless: true });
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
const jpegPath = path.join(ART, 'sample.jpg');
const results = [];
let postCalls = 0;

page.on('request', (req) => {
  if (req.method() === 'POST' && /\/api\/posts\/today\/?$/.test(new URL(req.url()).pathname)) {
    postCalls += 1;
  }
});

try {
  await register(page, suffix);
  results.push(['register', 'ok']);
  await makeJpeg(page, jpegPath);

  // 1) Share click opens confirm modal; does not upload yet
  await reachCaption(page, jpegPath);
  postCalls = 0;
  await page.getByTestId('upload-next').click();
  await page.getByTestId('upload-share-confirm-dialog').waitFor({ timeout: 5000 });
  const dialogText = await page.getByTestId('upload-share-confirm-dialog').innerText();
  if (!dialogText.includes('오늘의 한 장을 저장할까요?')) throw new Error('Missing save title');
  if (!dialogText.includes('아직 나만 볼 수 있어요')) throw new Error('Missing private-until-confirm copy');
  if (!dialogText.includes('저장하기')) throw new Error('Missing save action');
  if (dialogText.includes('확정하시겠습니까?')) throw new Error('Save dialog still uses confirm copy');
  if (dialogText.includes('공유하기')) throw new Error('Save dialog still uses share copy');
  await page.waitForTimeout(400);
  if (postCalls !== 0) throw new Error(`Upload fired before confirm (calls=${postCalls})`);
  await page.screenshot({ path: path.join(ART, '01-modal-open.png'), fullPage: false });
  results.push(['open-modal-no-upload', 'ok']);

  // 2) Cancel closes modal, keeps compose state, no upload
  await page.getByTestId('upload-share-cancel').click();
  await page.getByTestId('upload-share-confirm-dialog').waitFor({ state: 'hidden', timeout: 5000 });
  await page.getByTestId('upload-caption-stage').waitFor({ timeout: 5000 });
  const captionValue = await page.getByLabel('오늘의 한 줄', { exact: true }).inputValue();
  if (captionValue !== '저장 확인 모달 E2E') throw new Error('Compose state lost after cancel');
  if (postCalls !== 0) throw new Error(`Upload fired on cancel (calls=${postCalls})`);
  await page.screenshot({ path: path.join(ART, '02-cancel.png'), fullPage: false });
  results.push(['cancel-keeps-state', 'ok']);

  // Backdrop / ESC close
  await page.getByTestId('upload-next').click();
  await page.getByTestId('upload-share-confirm-dialog').waitFor({ timeout: 5000 });
  await page.keyboard.press('Escape');
  await page.getByTestId('upload-share-confirm-dialog').waitFor({ state: 'hidden', timeout: 5000 });
  results.push(['esc-close', 'ok']);

  await page.getByTestId('upload-next').click();
  await page.getByTestId('upload-share-confirm-dialog').waitFor({ timeout: 5000 });
  await page.getByTestId('upload-share-confirm-dialog').click({ position: { x: 8, y: 8 } });
  await page.getByTestId('upload-share-confirm-dialog').waitFor({ state: 'hidden', timeout: 5000 });
  results.push(['backdrop-close', 'ok']);

  // 3) Confirm runs real upload
  await page.getByTestId('upload-next').click();
  await page.getByTestId('upload-share-confirm-dialog').waitFor({ timeout: 5000 });
  postCalls = 0;
  await page.getByTestId('upload-share-confirm').click();
  await page.getByTestId('upload-manage').waitFor({ timeout: 20000 });
  if (postCalls < 1) throw new Error('Confirm did not upload');
  await page.screenshot({ path: path.join(ART, '03-confirmed-upload.png'), fullPage: false });
  results.push(['confirm-uploads', 'ok']);

  console.log(JSON.stringify({ ok: true, results, postCalls, art: ART }, null, 2));
} catch (err) {
  await page.screenshot({ path: path.join(ART, '99-error.png'), fullPage: false }).catch(() => null);
  console.error(JSON.stringify({ ok: false, results, error: String(err) }, null, 2));
  process.exitCode = 1;
} finally {
  await browser.close();
}
