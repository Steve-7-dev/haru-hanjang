/**
 * Create crop gestures + feed without the end Memories card.
 * Usage: E2E_SEED=1 npm run start
 *        BASE_URL=http://127.0.0.1:3000 node scripts/create-crop-gestures-e2e.mjs
 */
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const BASE = (process.env.BASE_URL || 'http://127.0.0.1:3000').replace(/\/$/, '');
const OUT = process.env.SHOT_DIR || '/opt/cursor/artifacts/create-crop-gestures';
const STORE =
  process.env.STORE_SHOT_DIR ||
  '/cursor/stores/bc-e0769883-5786-4e4f-acd3-f34f57583b26/media/create-crop-gestures';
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
}

async function makeJpeg(page, filePath) {
  const b64 = await page.evaluate(async () => {
    const canvas = document.createElement('canvas');
    canvas.width = 800;
    canvas.height = 1000;
    const ctx = canvas.getContext('2d');
    const g = ctx.createLinearGradient(0, 0, 800, 1000);
    g.addColorStop(0, '#f5c6d9');
    g.addColorStop(0.45, '#7fa9d4');
    g.addColorStop(1, '#c5e8ef');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 800, 1000);
    ctx.fillStyle = '#1b1b1f';
    ctx.fillRect(40, 40, 720, 80);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 64px sans-serif';
    ctx.fillText('하루한장', 220, 520);
    ctx.fillStyle = '#111';
    ctx.fillRect(40, 880, 720, 80);
    return canvas.toDataURL('image/jpeg', 0.92).split(',')[1];
  });
  fs.writeFileSync(filePath, Buffer.from(b64, 'base64'));
}

async function twoFinger(page, start, end, steps = 10) {
  const session = await page.context().newCDPSession(page);
  const point = (p, id) => ({ x: p.x, y: p.y, id, radiusX: 8, radiusY: 8, force: 1 });
  await session.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: start.map((p, id) => point(p, id)),
  });
  for (let i = 1; i <= steps; i += 1) {
    const t = i / steps;
    const pts = start.map((p, idx) =>
      point(
        {
          x: p.x + (end[idx].x - p.x) * t,
          y: p.y + (end[idx].y - p.y) * t,
        },
        idx,
      ),
    );
    await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pts });
  }
  await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await session.detach();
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
    extraHTTPHeaders: { 'x-forwarded-for': `203.0.113.${(stamp % 180) + 30}` },
  });
  const page = await context.newPage();

  await page.goto(`${BASE}/login`, { waitUntil: 'networkidle' });
  const registered = await page.evaluate(async (body) => {
    const res = await fetch('/api/auth/register', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    return { ok: res.ok, json: await res.json() };
  }, {
    email: `crop_${stamp}@example.com`,
    password: 'password12345',
    passwordConfirm: 'password12345',
    nickname: `cr${String(stamp).slice(-6)}`,
  });
  assert(registered.ok, `register ${JSON.stringify(registered.json)}`);

  const jpegPath = path.join(OUT, 'sample.jpg');
  await makeJpeg(page, jpegPath);

  await page.goto(`${BASE}/create`, { waitUntil: 'networkidle' });
  await page.getByTestId('upload-pick-stage').waitFor({ timeout: 10000 });
  await page.locator('[data-testid="upload-pick-stage"] input[type="file"]').first().setInputFiles(jpegPath);
  await page.getByTestId('upload-crop-stage').waitFor({ timeout: 10000 });
  await page.waitForTimeout(250);

  console.log('1) default crop chrome');
  assert((await page.getByRole('button', { name: '정사각' }).count()) === 0, 'square chip gone');
  assert((await page.getByRole('button', { name: '세로' }).count()) === 0, 'portrait chip gone');
  assert((await page.getByLabel('확대').count()) === 0, 'zoom slider gone');
  assert((await page.getByText('드래그로 이동 · 핀치로 확대').count()) === 0, 'old helper gone');
  assert((await page.getByTestId('upload-crop-gesture-hint').count()) === 1, 'gesture hint visible');
  assert((await page.getByTestId('upload-crop-filters').count()) === 1, 'filter row on crop');
  assert((await page.getByText('필터', { exact: true }).count()) === 0, 'no 필터 section label');
  assert((await page.getByRole('tab', { name: '조정' }).count()) === 0, 'no adjust on crop');
  const frameBox = await page.getByTestId('upload-crop-frame').boundingBox();
  assert(frameBox, 'crop frame box');
  assert(Math.abs(frameBox.width - frameBox.height) < 2, `square frame ${frameBox.width}x${frameBox.height}`);
  const viewportMeta = await page.locator('meta[name="viewport"]').getAttribute('content');
  assert(String(viewportMeta).includes('user-scalable=no'), `viewport lock ${viewportMeta}`);
  const dots = await page.locator('.upload-step-dots span').count();
  assert(dots === 3, `step dots ${dots}`);

  for (const theme of ['dark', 'light']) {
    await setTheme(page, theme);
    await page.waitForTimeout(200);
    await shot(page, `${theme}-crop-default.png`);
  }
  await setTheme(page, 'dark');

  console.log('2) pinch shrink, rotate, hint hides');
  const box = await page.getByTestId('upload-crop-frame').boundingBox();
  assert(box, 'frame for pinch');
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  await twoFinger(
    page,
    [
      { x: cx - 70, y: cy },
      { x: cx + 70, y: cy },
    ],
    [
      { x: cx - 28, y: cy },
      { x: cx + 28, y: cy },
    ],
  );
  await page.waitForTimeout(150);
  assert((await page.getByTestId('upload-crop-gesture-hint').count()) === 0, 'hint hides after pinch');
  const shrunk = Number(await page.getByTestId('upload-crop-frame').getAttribute('data-crop-scale'));
  const minScale = Number(await page.getByTestId('upload-crop-frame').getAttribute('data-crop-min-scale'));
  assert(shrunk < 0.98, `pinch shrink scale ${shrunk}`);
  assert(shrunk + 0.02 >= minScale, `shrink stays >= min ${shrunk} vs ${minScale}`);

  await twoFinger(
    page,
    [
      { x: cx - 50, y: cy },
      { x: cx + 50, y: cy },
    ],
    [
      { x: cx, y: cy - 50 },
      { x: cx, y: cy + 50 },
    ],
  );
  await page.waitForTimeout(150);
  const rotated = Number(await page.getByTestId('upload-crop-frame').getAttribute('data-crop-rotate'));
  assert(Math.abs(rotated) >= 40, `two-finger rotate ${rotated}`);

  await page.getByTestId('upload-crop-rotate').click();
  await page.waitForTimeout(120);
  const afterButton = Number(await page.getByTestId('upload-crop-frame').getAttribute('data-crop-rotate'));
  assert(afterButton !== rotated, `90deg button ${rotated} -> ${afterButton}`);

  await page.getByTestId('upload-crop-filter-mono').click();
  await page.waitForTimeout(150);

  for (const theme of ['dark', 'light']) {
    await setTheme(page, theme);
    await page.waitForTimeout(200);
    await shot(page, `${theme}-crop-shrunk-rotated.png`);
  }
  await setTheme(page, 'dark');

  console.log('3) bake into saved image');
  await page.getByTestId('upload-next').click();
  await page.getByTestId('upload-edit-stage').waitFor({ timeout: 10000 });
  assert((await page.getByTestId('upload-crop-filters').count()) === 0, 'filters not duplicated on edit');
  assert((await page.locator('.upload-step-dots span').count()) === 3, 'edit still has 3 dots');
  await page.getByTestId('upload-next').click();
  await page.getByTestId('upload-caption-stage').waitFor({ timeout: 15000 });
  const baked = await page.evaluate(async () => {
    const img = document.querySelector('[data-testid="upload-caption-media"] img, [data-testid="upload-caption-media"]');
    const el = img instanceof HTMLImageElement ? img : document.querySelector('[data-testid="upload-caption-thumb"] img');
    if (!(el instanceof HTMLImageElement)) return { ok: false, reason: 'missing caption image' };
    if (!el.complete) {
      await new Promise((resolve, reject) => {
        el.onload = resolve;
        el.onerror = reject;
      });
    }
    const canvas = document.createElement('canvas');
    canvas.width = el.naturalWidth;
    canvas.height = el.naturalHeight;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(el, 0, 0);
    const sample = (x, y) => {
      const d = ctx.getImageData(x, y, 1, 1).data;
      return [d[0], d[1], d[2]];
    };
    return {
      ok: true,
      w: el.naturalWidth,
      h: el.naturalHeight,
      corner: sample(8, 8),
      mid: sample(Math.floor(el.naturalWidth / 2), Math.floor(el.naturalHeight / 2)),
    };
  });
  assert(baked.ok, baked.reason || 'bake inspect');
  assert(baked.w === baked.h, `saved image square ${baked.w}x${baked.h}`);
  const cornerDark = baked.corner[0] + baked.corner[1] + baked.corner[2] < 420;
  assert(cornerDark, `letterbox/blur fill at corner ${baked.corner}`);

  for (const theme of ['dark', 'light']) {
    await setTheme(page, theme);
    await page.waitForTimeout(200);
    await shot(page, `${theme}-saved-result.png`);
  }
  await setTheme(page, 'dark');

  await page.getByTestId('upload-next').click();
  await page.getByTestId('upload-share-confirm-dialog').waitFor({ timeout: 5000 });
  await page.getByTestId('upload-share-confirm').click();
  await page.getByTestId('upload-manage').waitFor({ timeout: 20000 });
  await page.getByRole('button', { name: '오늘의 사진 확정' }).click();
  await page.getByTestId('upload-day-confirm-dialog').waitFor({ timeout: 5000 });
  await page.getByRole('button', { name: '확정하기' }).click();
  await page.getByTestId('upload-day-confirm-dialog').waitFor({ state: 'detached', timeout: 10000 });
  await page.getByTestId('confirm-reveal').waitFor({ timeout: 5000 }).catch(() => null);
  await page.getByTestId('confirm-reveal').waitFor({ state: 'detached', timeout: 5000 }).catch(() => null);

  console.log('4) feed ends without Memories card');
  await page.goto(`${BASE}/feed`, { waitUntil: 'networkidle' });
  await page.getByTestId('feed-author-handle').first().waitFor({ timeout: 15000 });
  assert((await page.getByTestId('feed-end-card').count()) === 0, 'feed end card gone');
  assert((await page.getByText('달력 보기').count()) === 0, 'calendar button gone');
  assert((await page.getByText('내일 또 한 장으로 만나요').count()) === 0, 'end copy gone');
  const feedBottom = await page.evaluate(() => {
    const feed = document.querySelector('.feed');
    const last = [...document.querySelectorAll('.post-card')].at(-1);
    const nav = document.querySelector('.nav');
    if (!feed || !last) return null;
    const lastBox = last.getBoundingClientRect();
    const navBox = nav?.getBoundingClientRect();
    return {
      lastBottom: lastBox.bottom,
      navTop: navBox?.top ?? window.innerHeight,
      endCard: Boolean(document.querySelector('[data-testid="feed-end-card"]')),
    };
  });
  assert(feedBottom && !feedBottom.endCard, 'no end card in DOM');
  assert(feedBottom.lastBottom <= feedBottom.navTop + 1, `last post overlaps dock ${JSON.stringify(feedBottom)}`);

  await page.goto(`${BASE}/profile`, { waitUntil: 'networkidle' });
  assert((await page.getByTestId('lookback-entry').count()) === 1, 'profile Memories stays');
  await page.goto(`${BASE}/lookback`, { waitUntil: 'networkidle' });
  assert((await page.getByTestId('lookback-title').count()) === 1, 'lookback stays');

  await page.goto(`${BASE}/feed`, { waitUntil: 'networkidle' });
  await page.getByTestId('feed-author-handle').first().waitFor({ timeout: 15000 });
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await page.waitForTimeout(200);
  for (const theme of ['dark', 'light']) {
    await setTheme(page, theme);
    await page.waitForTimeout(200);
    await shot(page, `${theme}-feed-no-end-card.png`);
  }

  console.log('CREATE CROP GESTURES E2E OK');
} catch (err) {
  await pageShotSafe();
  console.error(err);
  process.exitCode = 1;
} finally {
  await browser.close();
}

async function pageShotSafe() {
  try {
    const pages = browser.contexts()[0]?.pages() || [];
    if (pages[0]) await shot(pages[0], '99-error.png');
  } catch {
    /* ignore */
  }
}
