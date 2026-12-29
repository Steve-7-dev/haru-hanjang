/**
 * Logo loader: centered on every full-screen load, one glass circle for all three stages,
 * bare sunglasses, static logo under reduced motion.
 * Usage: E2E_SEED=1 npm run start
 *        BASE_URL=http://127.0.0.1:3000 node scripts/logo-loading-e2e.mjs
 */
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const BASE = (process.env.BASE_URL || 'http://127.0.0.1:3000').replace(/\/$/, '');
const OUT = process.env.SHOT_DIR || '/opt/cursor/artifacts/logo-loading-polish';
const VIEWPORT = { width: 390, height: 844 };
const stamp = Date.now();
fs.mkdirSync(OUT, { recursive: true });

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

function assertNear(label, actual, expected) {
  assert(Math.abs(actual - expected) <= 1, `${label}: ${actual} should be ${expected}`);
}

/** Time in the middle of each stage's hold within the 2250ms loop. */
const STAGE_TIMES = { bg: 500, glasses: 1250, logo: 2000 };

async function freezeAt(page, ms) {
  await page.evaluate(async (time) => {
    await Promise.all([...document.querySelectorAll('.cycle-loader-logo')].map((img) => img.decode()));
    for (const animation of document.getAnimations()) {
      if (animation.animationName !== 'cycleLoaderSwap') continue;
      animation.pause();
      animation.currentTime = time;
    }
  }, ms);
}

function visibleStages(page) {
  return page.locator('.cycle-loader-frame').evaluateAll((frames) =>
    frames
      .filter((el) => Number(getComputedStyle(el).opacity) > 0.01)
      .map((el) => el.querySelector('img').dataset.cycleIcon),
  );
}

async function assertScreenCentered(page, label) {
  const disc = page.getByTestId('cycle-loader-disc');
  await disc.first().waitFor();
  assert((await disc.count()) === 1, `${label}: one loader on screen`);
  const box = await disc.boundingBox();
  assertNear(`${label} center x`, box.x + box.width / 2, VIEWPORT.width / 2);
  assertNear(`${label} center y`, box.y + box.height / 2, VIEWPORT.height / 2);
}

const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.CHROME_PATH || undefined,
});
try {
  const context = await browser.newContext({
    viewport: VIEWPORT,
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    locale: 'ko-KR',
    extraHTTPHeaders: { 'x-forwarded-for': '203.0.113.51' },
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
    email: `loader_${stamp}@example.com`,
    password: 'password12345',
    passwordConfirm: 'password12345',
    nickname: `로딩${String(stamp).slice(-6)}`,
  });
  assert(registered.ok, `register ${JSON.stringify(registered.json)}`);
  const userId = registered.json.user.id;

  // Unanswered data requests keep each real screen in its loading state.
  await context.route('**/api/**', () => {});

  console.log('1) circle is on the exact screen center of every full-screen load');
  for (const route of [
    '/feed',
    '/explore',
    '/create',
    '/profile',
    '/settings',
    '/comments/none',
    `/u/${userId}`,
  ]) {
    await page.goto(`${BASE}${route}`, { waitUntil: 'load' });
    await assertScreenCentered(page, route);
  }

  console.log('2) section loaders are centered inside their card');
  await page.goto(`${BASE}/lookback`, { waitUntil: 'load' });
  const section = page.getByTestId('cycle-loader').first();
  await section.waitFor();
  const outer = await section.boundingBox();
  const inner = await section.getByTestId('cycle-loader-disc').boundingBox();
  assertNear('section center x', inner.x + inner.width / 2, outer.x + outer.width / 2);
  assertNear('section center y', inner.y + inner.height / 2, outer.y + outer.height / 2);
  assertNear('card center x', inner.x + inner.width / 2, VIEWPORT.width / 2);

  console.log('3) three stages swap inside one glass circle, dark and light');
  for (const theme of ['dark', 'light']) {
    await page.evaluate((t) => localStorage.setItem('haru-theme', t), theme);
    await page.goto(`${BASE}/feed`, { waitUntil: 'load' });
    await assertScreenCentered(page, `/feed ${theme}`);
    const disc = page.getByTestId('cycle-loader-disc');
    const discBox = await disc.boundingBox();
    const glass = await disc.evaluate((el) => {
      const style = getComputedStyle(el);
      return { radius: style.borderRadius, background: style.backgroundColor };
    });
    assert(glass.radius === '50%', `${theme} circle radius ${glass.radius}`);
    const alpha = Number(glass.background.match(/^rgba\(.*, ([\d.]+)\)$/)?.[1]);
    assert(alpha > 0 && alpha < 1, `${theme} circle is not translucent: ${glass.background}`);

    for (const [index, [stage, time]] of Object.entries(STAGE_TIMES).entries()) {
      await freezeAt(page, time);
      const visible = await visibleStages(page);
      assert(visible.join() === stage, `${theme} ${stage}: visible ${visible}`);
      const icon = await page.locator(`[data-cycle-icon="${stage}"]`).boundingBox();
      assertNear(`${theme} ${stage} x`, icon.x + icon.width / 2, discBox.x + discBox.width / 2);
      assertNear(`${theme} ${stage} y`, icon.y + icon.height / 2, discBox.y + discBox.height / 2);
      assert(Math.hypot(icon.width, icon.height) < discBox.width, `${stage} fits the circle`);
      await page.screenshot({ path: path.join(OUT, `${theme}-${index + 1}-${stage}.png`) });
    }

    const painted = await page.locator('[data-cycle-icon="glasses"]').evaluate((img) => {
      const layers = [];
      for (let el = img; !el.matches('.cycle-loader-disc'); el = el.parentElement) {
        const style = getComputedStyle(el);
        layers.push(style.backgroundColor, style.backgroundImage, style.boxShadow, style.borderTopWidth);
      }
      return layers.filter((v) => !['rgba(0, 0, 0, 0)', 'none', '0px'].includes(v));
    });
    assert(painted.length === 0, `sunglasses must have no tile behind them: ${painted}`);
  }

  console.log('4) reduced motion: static full logo in the same circle');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(`${BASE}/feed`, { waitUntil: 'load' });
  await assertScreenCentered(page, '/feed reduced motion');
  assert((await visibleStages(page)).join() === 'logo', 'only the full logo is visible');
  const running = await page.evaluate(
    () => document.getAnimations().filter((a) => a.animationName === 'cycleLoaderSwap').length,
  );
  assert(running === 0, 'loader must not animate');

  console.log('LOGO LOADING E2E OK');
} finally {
  await browser.close();
}
