/**
 * E2E: Adjust numeric controls + before/after split compare on edit stage.
 */
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const BASE = process.env.BASE_URL || 'http://127.0.0.1:3000';
const OUT = '/cursor/stores/bc-e0769883-5786-4e4f-acd3-f34f57583b26/media/edit-numeric-split';
const ART = '/opt/cursor/artifacts/edit-numeric-split';
fs.mkdirSync(OUT, { recursive: true });
fs.mkdirSync(ART, { recursive: true });

async function register(page, suffix) {
  const email = `edit.num.${suffix}@example.com`;
  const password = 'TestPass123!';
  const nickname = `en${suffix}`.slice(0, 20);
  await page.goto(`${BASE}/register`, { waitUntil: 'networkidle' });
  await page.locator('input[placeholder="이메일"]').fill(email);
  await page.getByRole('button', { name: '다음' }).click();
  await page.locator('input[placeholder="비밀번호"]').fill(password);
  await page.locator('input[placeholder="비밀번호 확인"]').fill(password);
  await page.getByRole('button', { name: '다음' }).click();
  await page.locator('input[placeholder="닉네임"]').fill(nickname);
  await page.getByRole('button', { name: '가입하기' }).click();
  await page.waitForURL(/\/feed/, { timeout: 20000 });
}

async function shot(page, name) {
  const file = path.join(OUT, name);
  await page.screenshot({ path: file, fullPage: false });
  fs.copyFileSync(file, path.join(ART, name));
  return file;
}

async function makeSample(page) {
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
  return jpegPath;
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
let pass = 0;
let fail = 0;

function record(name, ok, detail) {
  results.push({ name, ok, detail });
  if (ok) {
    pass += 1;
    console.log(`ok - ${name}`);
  } else {
    fail += 1;
    console.error(`fail - ${name}: ${detail}`);
  }
}

try {
  await register(page, suffix);
  record('register', true);

  await page.goto(`${BASE}/create`, { waitUntil: 'networkidle' });
  const jpegPath = await makeSample(page);
  await page.locator('[data-testid="upload-pick-stage"] input[type="file"]').first().setInputFiles(jpegPath);
  await page.getByTestId('upload-crop-stage').waitFor({ timeout: 10000 });
  await page.getByTestId('upload-crop-filter-vivid').click();
  await page.getByTestId('upload-next').click();
  await page.getByTestId('upload-edit-stage').waitFor({ timeout: 10000 });
  record('reach-edit', true);

  // Filter intensity numeric control
  const strength = page.getByTestId('upload-filter-strength');
  await strength.waitFor({ timeout: 5000 });
  const strengthInput = strength.locator('.upload-numeric-input');
  await strengthInput.fill('0.42');
  await strengthInput.blur();
  const strengthVal = await strengthInput.inputValue();
  const strengthRange = await strength.locator('input[type="range"]').inputValue();
  record(
    'filter-numeric-sync',
    strengthVal === '0.42' && Math.abs(Number(strengthRange) - 0.42) < 0.001,
    `input=${strengthVal} range=${strengthRange}`,
  );
  await strength.getByRole('button', { name: '필터 강도 증가' }).click();
  const afterPlus = await strengthInput.inputValue();
  record('filter-step-plus', afterPlus === '0.43', afterPlus);

  // Adjust numeric controls
  const brightness = page.getByTestId('upload-adjust-brightness');
  await brightness.waitFor();
  const brightInput = brightness.locator('.upload-numeric-input');
  await brightInput.fill('1.22');
  await brightInput.blur();
  const brightRange = await brightness.locator('input[type="range"]').inputValue();
  record(
    'brightness-numeric-sync',
    (await brightInput.inputValue()) === '1.22' && Math.abs(Number(brightRange) - 1.22) < 0.001,
    `input=${await brightInput.inputValue()} range=${brightRange}`,
  );

  await brightInput.fill('9');
  await brightInput.blur();
  const clamped = await brightInput.inputValue();
  const clampedRange = await brightness.locator('input[type="range"]').inputValue();
  record(
    'brightness-clamp-max',
    clamped === '1.3' && Math.abs(Number(clampedRange) - 1.3) < 0.001,
    `input=${clamped} range=${clampedRange}`,
  );

  await brightness.getByRole('button', { name: '밝기 감소' }).click();
  const stepped = await brightInput.inputValue();
  record('brightness-step-minus', stepped === '1.29', stepped);

  await brightness.locator('input[type="range"]').fill('0.85');
  const fromSlider = await brightInput.inputValue();
  record('brightness-slider-to-input', fromSlider === '0.85', fromSlider);

  // Layout should not overflow 390px viewport
  const overflow = await page.evaluate(() => {
    const stage = document.querySelector('[data-testid="upload-edit-stage"]');
    if (!stage) return 'missing-stage';
    const rect = stage.getBoundingClientRect();
    return rect.width > 390.5 ? `stage-width=${rect.width}` : null;
  });
  record('layout-390', overflow == null, overflow || 'ok');
  await shot(page, '01-adjust-numeric.png');

  // Split compare
  const holdHint = await page.getByText('길게 눌러 원본 비교').count();
  record('no-press-hold-hint', holdHint === 0, `count=${holdHint}`);

  const toggle = page.getByTestId('upload-compare-toggle');
  await toggle.click();
  const preview = page.getByTestId('upload-edit-preview');
  await page.getByTestId('upload-compare-divider').waitFor({ timeout: 5000 });
  const compareAttr = await preview.getAttribute('data-compare');
  const splitAttr = await preview.getAttribute('data-split');
  const labels = await page.locator('.upload-compare-label').allTextContents();
  record(
    'compare-toggle-on-50',
    compareAttr === 'on' && splitAttr === '50' && labels.includes('원본') && labels.includes('수정본'),
    `compare=${compareAttr} split=${splitAttr} labels=${labels.join(',')}`,
  );
  await shot(page, '02-compare-50.png');

  const divider = page.getByTestId('upload-compare-divider');
  const box = await preview.boundingBox();
  if (!box) throw new Error('preview missing box');
  await divider.hover();
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.25, box.y + box.height * 0.5, { steps: 8 });
  await page.mouse.up();
  await page.waitForTimeout(100);
  const splitAfter = Number(await preview.getAttribute('data-split'));
  record('compare-drag-left', splitAfter >= 20 && splitAfter <= 35, `split=${splitAfter}`);
  await shot(page, '03-compare-drag.png');

  await toggle.click();
  const compareOff = await preview.getAttribute('data-compare');
  const dividerGone = await page.getByTestId('upload-compare-divider').count();
  record('compare-toggle-off', compareOff === 'off' && dividerGone === 0, `compare=${compareOff}`);

  console.log(JSON.stringify({ ok: fail === 0, pass, fail, results }, null, 2));
  if (fail > 0) process.exitCode = 1;
} catch (err) {
  await shot(page, '99-error.png').catch(() => null);
  console.error(JSON.stringify({ ok: false, pass, fail, results, error: String(err) }, null, 2));
  process.exitCode = 1;
} finally {
  await browser.close();
}
