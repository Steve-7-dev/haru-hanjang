/**
 * Memories date range: default last month, change range, empty range.
 * Usage: E2E_SEED=1 npm run start
 *        BASE_URL=http://127.0.0.1:3000 node scripts/lookback-range-e2e.mjs
 */
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const BASE = (process.env.BASE_URL || 'http://127.0.0.1:3000').replace(/\/$/, '');
const OUT = process.env.SHOT_DIR || '/opt/cursor/artifacts/create-crop-gestures';
const STORE =
  process.env.STORE_SHOT_DIR ||
  '/cursor/stores/bc-e0769883-5786-4e4f-acd3-f34f57583b26/media/create-crop-gestures';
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

async function settleSlideshow(page) {
  const toggle = page.getByTestId('lookback-play-toggle');
  if ((await toggle.getAttribute('aria-label')) === '일시정지') {
    await toggle.click();
  }
  await page.waitForFunction(() => document.querySelectorAll('.lookback-caption-out').length === 0, null, {
    timeout: 2500,
  });
  const copies = await page.locator('.lookback-caption-copy').count();
  assert(copies === 1, `settled caption copies ${copies}`);
  const lines = await page.locator('[data-testid="lookback-caption-line"]').count();
  assert(lines <= 1, `settled caption lines ${lines}`);
}

async function setTheme(page, theme) {
  await page.evaluate((next) => {
    localStorage.setItem('haru-theme', next);
    document.documentElement.setAttribute('data-theme', next);
    document.documentElement.style.colorScheme = next;
  }, theme);
}

function kstDayKey(date = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Seoul',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

function monthAgo(today) {
  const [y, m, d] = today.split('-').map(Number);
  let year = y;
  let month = m - 1;
  if (month < 1) {
    month = 12;
    year -= 1;
  }
  const last = new Date(Date.UTC(year, month, 0, 12)).getUTCDate();
  const day = Math.min(d, last);
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function shiftDay(dayKey, delta) {
  const [y, m, d] = dayKey.split('-').map(Number);
  const utc = new Date(Date.UTC(y, m - 1, d + delta, 12));
  return `${utc.getUTCFullYear()}-${String(utc.getUTCMonth() + 1).padStart(2, '0')}-${String(utc.getUTCDate()).padStart(2, '0')}`;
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
    viewport: { width: 375, height: 812 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    locale: 'ko-KR',
    extraHTTPHeaders: { 'x-forwarded-for': `203.0.113.${(stamp % 160) + 40}` },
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
    email: `range_${stamp}@example.com`,
    password: 'password12345',
    passwordConfirm: 'password12345',
    nickname: `rg${String(stamp).slice(-6)}`,
  });
  assert(registered.ok, `register ${JSON.stringify(registered.json)}`);

  const today = kstDayKey();
  const startDefault = monthAgo(today);
  const older = shiftDay(startDefault, -5);

  const seeded = await page.evaluate(async (extra) => {
    const res = await fetch('/api/e2e/seed-lookback', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ days: 5, extraDayKeys: extra }),
    });
    return { ok: res.ok, json: await res.json().catch(() => ({})) };
  }, [older]);
  assert(seeded.ok, `seed ${JSON.stringify(seeded.json)}`);

  await page.goto(`${BASE}/lookback`, { waitUntil: 'networkidle' });
  await page.getByTestId('lookback-range').waitFor({ timeout: 15000 });
  await page.getByTestId('lookback-stage').waitFor({ timeout: 15000 });

  console.log('1) default last-month range');
  assert((await page.getByTestId('lookback-periods').count()) === 0, 'period tabs gone');
  assert((await page.getByTestId('memories-month-recap').count()) === 0, 'month recap gone');
  assert((await page.getByTestId('memories-on-this-day').count()) === 0, 'on this day gone');
  assert((await page.getByText('Memories BGM').count()) === 0, 'Memories BGM label gone');
  assert((await page.getByText('1주일 전 오늘').count()) === 0, 'week-ago pack gone');
  assert((await page.getByText('1년 전 오늘').count()) === 0, 'year-ago pack gone');
  const startVal = await page.getByTestId('lookback-start').inputValue();
  const endVal = await page.getByTestId('lookback-end').inputValue();
  assert(startVal === startDefault, `default start ${startVal} != ${startDefault}`);
  assert(endVal === today, `default end ${endVal} != ${today}`);
  assert((await page.getByTestId('lookback-preset').getAttribute('data-preset')) === 'month', 'default preset month');
  const defaultCount = Number(await page.getByTestId('lookback-stage').getAttribute('data-slide-count'));
  assert(defaultCount === 5, `default last-month slides ${defaultCount}`);

  const compactStart = `${startDefault.slice(2, 4)}.${startDefault.slice(5, 7)}.${startDefault.slice(8, 10)}`;
  const compactEnd = `${today.slice(2, 4)}.${today.slice(5, 7)}.${today.slice(8, 10)}`;
  assert((await page.getByTestId('lookback-start-label').innerText()) === compactStart, `compact start label ${compactStart}`);
  assert((await page.getByTestId('lookback-end-label').innerText()) === compactEnd, `compact end label ${compactEnd}`);
  assert(/^\d{2}\.\d{2}\.\d{2}$/.test(compactStart) && /^\d{2}\.\d{2}\.\d{2}$/.test(compactEnd), 'dates include year');
  assert((await page.getByTestId('lookback-range-span').innerText()).includes('~'), 'date span uses tilde');
  const bgmTrigger = (await page.getByTestId('lookback-bgm-picker-trigger').innerText()).trim();
  assert(bgmTrigger.includes('기본'), `BGM short name ${bgmTrigger}`);
  assert((await page.getByTestId('lookback-bgm-picker-trigger').locator('svg').count()) >= 2, 'BGM icon and chevron');

  const layout = await page.evaluate(() => {
    const start = document.querySelector('[data-testid="lookback-start"]');
    const end = document.querySelector('[data-testid="lookback-end"]');
    const preset = document.querySelector('[data-testid="lookback-preset-trigger"]');
    const bgm = document.querySelector('[data-testid="lookback-bgm-picker-trigger"]');
    const row = document.querySelector('[data-testid="lookback-settings-row"]');
    if (![start, end, preset, bgm, row].every((el) => el instanceof HTMLElement)) return null;
    const box = (el) => {
      const r = el.getBoundingClientRect();
      return {
        top: r.top,
        bottom: r.bottom,
        left: r.left,
        right: r.right,
        height: r.height,
        width: r.width,
        scrollWidth: el.scrollWidth,
        clientWidth: el.clientWidth,
      };
    };
    const labelFits = (trigger) => {
      const span = trigger.querySelector('span');
      if (!(span instanceof HTMLElement)) return false;
      return span.scrollWidth <= span.clientWidth + 1;
    };
    return {
      start: box(start),
      end: box(end),
      preset: box(preset),
      bgm: box(bgm),
      row: box(row),
      presetFits: labelFits(preset),
      bgmFits: labelFits(bgm),
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    };
  });
  assert(layout, 'range controls present');
  const tops = [layout.start.top, layout.end.top, layout.preset.top, layout.bgm.top];
  assert(Math.max(...tops) - Math.min(...tops) < 3, `settings share one row ${JSON.stringify(layout)}`);
  assert(layout.end.left > layout.start.right - 1, 'end date to the right of start');
  assert(layout.preset.left > layout.end.right - 1, 'quick-date to the right of dates');
  assert(layout.bgm.left > layout.preset.right - 1, 'BGM to the right of preset');
  assert(layout.scrollWidth <= layout.clientWidth + 1, `no horizontal scroll ${layout.scrollWidth}>${layout.clientWidth}`);
  assert(layout.bgm.right <= layout.clientWidth + 1, 'BGM stays in viewport');
  assert(layout.presetFits, `preset label clipped ${JSON.stringify(layout.preset)}`);
  assert(layout.bgmFits, `BGM label clipped ${JSON.stringify(layout.bgm)}`);
  assert(layout.preset.width < 92, `preset stays compact ${layout.preset.width}`);
  assert(layout.bgm.width < 108, `BGM stays compact ${layout.bgm.width}`);
  const gapAfterDates = layout.preset.left - layout.end.right;
  const gapAfterPreset = layout.bgm.left - layout.preset.right;
  assert(gapAfterDates >= 3 && gapAfterDates <= 7, `date-to-preset gap ${gapAfterDates}`);
  assert(gapAfterPreset >= 3 && gapAfterPreset <= 7, `preset-to-BGM gap ${gapAfterPreset}`);
  assert(layout.start.width >= 62, `start date widened ${layout.start.width}`);
  assert(layout.end.width >= 62, `end date widened ${layout.end.width}`);

  await page.getByTestId('lookback-preset-trigger').click();
  await page.getByTestId('lookback-preset-menu').waitFor();
  const presetMenu = await page.getByTestId('lookback-preset-menu').boundingBox();
  assert(presetMenu && presetMenu.x >= 0 && presetMenu.x + presetMenu.width <= 376, `preset menu clipped ${JSON.stringify(presetMenu)}`);
  assert(presetMenu.y >= 0 && presetMenu.y + presetMenu.height <= 812, `preset menu offscreen ${JSON.stringify(presetMenu)}`);
  for (const theme of ['dark', 'light']) {
    await setTheme(page, theme);
    await page.waitForTimeout(200);
    await shot(page, `${theme}-lookback-preset-open.png`);
  }
  await page.keyboard.press('Escape');
  await page.waitForTimeout(150);

  await page.getByTestId('lookback-bgm-picker-trigger').click();
  await page.getByTestId('lookback-bgm-picker-menu').waitFor();
  assert((await page.getByTestId('lookback-bgm-preview-calm-piano').count()) === 1, 'note preview present');
  const bgmMenu = await page.getByTestId('lookback-bgm-picker-menu').boundingBox();
  assert(bgmMenu && bgmMenu.x >= 0 && bgmMenu.x + bgmMenu.width <= 376, `BGM menu clipped ${JSON.stringify(bgmMenu)}`);
  assert(bgmMenu.y >= 0 && bgmMenu.y + bgmMenu.height <= 812, `BGM menu offscreen ${JSON.stringify(bgmMenu)}`);
  for (const theme of ['dark', 'light']) {
    await setTheme(page, theme);
    await page.waitForTimeout(200);
    await shot(page, `${theme}-lookback-bgm-open.png`);
  }
  await page.keyboard.press('Escape');
  await setTheme(page, 'dark');

  await settleSlideshow(page);
  for (const theme of ['dark', 'light']) {
    await setTheme(page, theme);
    await settleSlideshow(page);
    await page.waitForTimeout(200);
    await shot(page, `${theme}-lookback-default-range.png`);
    await shot(page, `${theme}-lookback-cleaned.png`);
  }
  await setTheme(page, 'dark');

  console.log('1a) slide date and caption flow with the photo');
  await page.getByTestId('lookback-play-toggle').click();
  const firstDate = (await page.getByTestId('lookback-caption-date').innerText()).trim();
  const firstLine = (await page.getByTestId('lookback-caption-line').innerText()).trim();
  assert(/^\d+월 \d+일$/.test(firstDate), `caption date ${firstDate}`);
  assert(firstLine.length > 0, 'caption line present');
  assert(firstDate !== '1월 1일' || firstLine.length > 0, 'caption is not date-only when a line exists');
  for (const theme of ['dark', 'light']) {
    await setTheme(page, theme);
    await page.waitForTimeout(200);
    await shot(page, `${theme}-lookback-caption-flow.png`);
  }
  await setTheme(page, 'dark');
  await page.getByTestId('lookback-next').click();
  await page.waitForTimeout(750);
  await settleSlideshow(page);
  const nextDate = (await page.getByTestId('lookback-caption-date').innerText()).trim();
  const nextLine = (await page.getByTestId('lookback-caption-line').innerText()).trim();
  assert(nextDate !== firstDate || nextLine !== firstLine, `caption flowed ${firstDate}/${firstLine} -> ${nextDate}/${nextLine}`);
  const captionText = (await page.getByTestId('lookback-caption').innerText()).replace(/\s+/g, ' ').trim();
  assert(captionText === `${nextDate} ${nextLine}`.trim(), `settled caption kept leftover text: ${captionText}`);
  assert((await page.locator('.lookback-caption-out').count()) === 0, 'outgoing caption remained after settle');

  await page.emulateMedia({ reducedMotion: 'reduce' });
  const motion = await page.evaluate(() => {
    const incoming = document.querySelector('.lookback-caption-in');
    const ken = document.querySelector('.lookback-ken-a, .lookback-ken-b');
    return {
      caption: incoming ? getComputedStyle(incoming).animationName : '',
      ken: ken ? getComputedStyle(ken).animationName : '',
    };
  });
  assert(motion.caption === 'none', `reduced motion caption ${motion.caption}`);
  assert(!motion.ken || motion.ken === 'none', `reduced motion ken ${motion.ken}`);
  await page.emulateMedia({ reducedMotion: 'no-preference' });

  console.log('1b) presets week, month, all');
  await page.getByTestId('lookback-preset-trigger').click();
  await page.getByTestId('lookback-preset-week').click();
  await page.waitForTimeout(400);
  await page.getByTestId('lookback-stage').waitFor({ timeout: 10000 });
  assert((await page.getByTestId('lookback-start').inputValue()) === shiftDay(today, -7), 'week start');
  assert((await page.getByTestId('lookback-end').inputValue()) === today, 'week end');
  assert((await page.getByTestId('lookback-preset').getAttribute('data-preset')) === 'week', 'week preset');
  const weekCount = Number(await page.getByTestId('lookback-stage').getAttribute('data-slide-count'));
  assert(weekCount === 5, `week slides ${weekCount}`);

  await page.getByTestId('lookback-preset-trigger').click();
  await page.getByTestId('lookback-preset-all').click();
  await page.waitForTimeout(400);
  await page.getByTestId('lookback-stage').waitFor({ timeout: 10000 });
  assert((await page.getByTestId('lookback-start').inputValue()) === older, `all start ${await page.getByTestId('lookback-start').inputValue()}`);
  assert((await page.getByTestId('lookback-end').inputValue()) === today, 'all end');
  assert((await page.getByTestId('lookback-preset').getAttribute('data-preset')) === 'all', 'all preset');
  const allCount = Number(await page.getByTestId('lookback-stage').getAttribute('data-slide-count'));
  assert(allCount === 6, `all slides ${allCount}`);

  await page.getByTestId('lookback-preset-trigger').click();
  await page.getByTestId('lookback-preset-month').click();
  await page.waitForTimeout(400);
  await page.getByTestId('lookback-stage').waitFor({ timeout: 10000 });
  assert((await page.getByTestId('lookback-start').inputValue()) === startDefault, 'month start restored');
  assert((await page.getByTestId('lookback-preset').getAttribute('data-preset')) === 'month', 'month preset');

  console.log('2) changing the range rebuilds immediately and keeps BGM');
  await page.getByTestId('lookback-bgm-picker-trigger').click();
  await page.getByTestId('lookback-bgm-track-calm-piano').click();
  await page.getByTestId('lookback-stage').waitFor();
  assert((await page.getByTestId('lookback-stage').getAttribute('data-bgm-track')) === 'calm-piano', 'picked piano');
  const storedBgm = await page.evaluate(() => localStorage.getItem('haru-lookback-bgm'));
  assert(storedBgm === 'calm-piano', `bgm persisted ${storedBgm}`);

  await page.getByTestId('lookback-start').fill(today);
  await page.waitForTimeout(400);
  await page.getByTestId('lookback-stage').waitFor({ timeout: 10000 });
  assert((await page.getByTestId('lookback-preset').getAttribute('data-preset')) === 'custom', 'manual edit is custom');
  const todayCount = Number(await page.getByTestId('lookback-stage').getAttribute('data-slide-count'));
  assert(todayCount === 1, `today-only slides ${todayCount}`);
  assert((await page.getByTestId('lookback-stage').getAttribute('data-bgm-track')) === 'calm-piano', 'bgm kept after range change');

  await page.getByTestId('lookback-start').fill(older);
  await page.getByTestId('lookback-end').fill(today);
  await page.waitForTimeout(400);
  await page.getByTestId('lookback-stage').waitFor({ timeout: 10000 });
  const wideCount = Number(await page.getByTestId('lookback-stage').getAttribute('data-slide-count'));
  assert(wideCount === 6, `widened range slides ${wideCount}`);
  assert((await page.getByTestId('lookback-end').inputValue()) === today, 'end today stays allowed');
  assert((await page.getByTestId('lookback-range-hint').count()) === 0, 'today end shows no future hint');

  for (const theme of ['dark', 'light']) {
    await setTheme(page, theme);
    await page.waitForTimeout(200);
    await shot(page, `${theme}-lookback-changed-range.png`);
  }
  await setTheme(page, 'dark');

  const future = shiftDay(today, 2);
  await page.getByTestId('lookback-end').evaluate((el, next) => {
    if (!(el instanceof HTMLInputElement)) return;
    const proto = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
    proto?.set?.call(el, next);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }, future);
  await page.waitForTimeout(250);
  const endAfterFuture = await page.getByTestId('lookback-end').inputValue();
  const futureHint = await page.getByTestId('lookback-range-hint').count();
  assert(endAfterFuture === today, `future end blocked ${future} -> ${endAfterFuture}`);
  assert(futureHint === 1, 'future end shows a hint');

  await page.getByTestId('lookback-start').fill(today);
  await page.waitForTimeout(250);
  await page.getByTestId('lookback-start').fill(older);
  await page.getByTestId('lookback-end').fill(today);
  await page.waitForTimeout(400);
  await page.getByTestId('lookback-stage').waitFor({ timeout: 10000 });
  assert((await page.getByTestId('lookback-end').inputValue()) === today, 'today end accepted after future reject');
  assert((await page.getByTestId('lookback-range-hint').count()) === 0, 'choosing today clears the future hint');

  console.log('3) empty range');
  const emptyDay = shiftDay(older, -3);
  await page.getByTestId('lookback-start').fill(emptyDay);
  await page.getByTestId('lookback-end').fill(emptyDay);
  await page.getByTestId('lookback-empty').waitFor({ timeout: 10000 });
  assert((await page.getByTestId('lookback-stage').count()) === 0, 'slideshow hidden when empty');
  assert((await page.getByText('이 기간에 올린 사진이 없어요.').count()) >= 1, 'empty copy');
  assert((await page.getByTestId('lookback-bgm-picker').count()) === 1, 'BGM picker remains when empty');
  assert((await page.getByTestId('lookback-preset').count()) === 1, 'preset remains when empty');

  for (const theme of ['dark', 'light']) {
    await setTheme(page, theme);
    await page.waitForTimeout(200);
    await shot(page, `${theme}-lookback-empty-range.png`);
  }

  const apiBad = await page.evaluate(async ({ start, end }) => {
    const future = await fetch(`/api/lookback?from=${start}&to=${end}`);
    const inverted = await fetch(`/api/lookback?from=${end}&to=${start}`);
    return { future: future.status, inverted: inverted.status };
  }, { start: emptyDay, end: shiftDay(today, 1) });
  assert(apiBad.future === 400, `future api ${apiBad.future}`);
  assert(apiBad.inverted === 400, `inverted api ${apiBad.inverted}`);

  console.log('4) brand icon goes home');
  await page.goto(`${BASE}/lookback`, { waitUntil: 'networkidle' });
  const homeBtn = page.getByRole('button', { name: '홈으로' });
  await homeBtn.waitFor({ timeout: 10000 });
  assert((await homeBtn.getAttribute('aria-label')) === '홈으로', 'home aria-label');
  await homeBtn.click();
  await page.waitForURL((url) => url.pathname === '/' || url.pathname === '/feed', { timeout: 10000 });
  await page.getByTestId('app-tab-bar').waitFor({ timeout: 10000 });
  assert(page.url().includes('/feed') || new URL(page.url()).pathname === '/', `home landed ${page.url()}`);

  console.log('LOOKBACK RANGE E2E OK');
} catch (err) {
  try {
    const pages = browser.contexts()[0]?.pages() || [];
    if (pages[0]) await shot(pages[0], 'lookback-99-error.png');
  } catch {
    /* ignore */
  }
  console.error(err);
  process.exitCode = 1;
} finally {
  await browser.close();
}
