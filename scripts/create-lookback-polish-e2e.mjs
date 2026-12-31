/**
 * Create + Memories polish: step-dot contrast, 오늘의 한 줄 dropdown,
 * BGM preview latency, and selection vs preview styling.
 * Usage: E2E_SEED=1 npm run start
 *        BASE_URL=http://127.0.0.1:3000 node scripts/create-lookback-polish-e2e.mjs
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

function parseRgb(value) {
  const raw = String(value || '').trim();
  const hex = /^#([0-9a-f]{6})$/i.exec(raw);
  if (hex) {
    return [
      Number.parseInt(hex[1].slice(0, 2), 16),
      Number.parseInt(hex[1].slice(2, 4), 16),
      Number.parseInt(hex[1].slice(4, 6), 16),
    ];
  }
  const match = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(raw);
  if (!match) throw new Error(`unparsed color ${value}`);
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

function relLum([r, g, b]) {
  const f = (c) => {
    const n = c / 255;
    return n <= 0.03928 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}

function contrast(a, b) {
  const l1 = relLum(a);
  const l2 = relLum(b);
  const [hi, lo] = l1 > l2 ? [l1, l2] : [l2, l1];
  return (hi + 0.05) / (lo + 0.05);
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

async function previewState(page) {
  return page.evaluate(() => {
    const audio = document.querySelector('[data-testid="lookback-bgm-preview-audio"]');
    if (!audio) return null;
    return {
      src: audio.getAttribute('src') || audio.src,
      paused: audio.paused,
      volume: audio.volume,
      currentSrc: audio.currentSrc,
      readyState: audio.readyState,
    };
  });
}

async function waitForPreview(page, predicate, message, timeout = 8000) {
  const start = Date.now();
  let current = await previewState(page);
  while (Date.now() - start < timeout) {
    current = await previewState(page);
    if (predicate(current)) return current;
    await page.waitForTimeout(20);
  }
  throw new Error(`${message}: ${JSON.stringify(current)}`);
}

async function rowStyle(page, previewTestId) {
  return page.evaluate((id) => {
    const note = document.querySelector(`[data-testid="${id}"]`);
    const row = note?.closest('[role="option"]');
    if (!note || !row) return null;
    const rowStyle = getComputedStyle(row);
    const noteStyle = getComputedStyle(note);
    return {
      selected: row.getAttribute('aria-selected'),
      previewing: row.getAttribute('data-previewing'),
      active: row.classList.contains('active'),
      rowBg: rowStyle.backgroundColor,
      rowShadow: rowStyle.boxShadow,
      noteShadow: noteStyle.boxShadow,
      noteOn: note.classList.contains('on'),
    };
  }, previewTestId);
}

async function measurePreviewStart(page, noteTestId, expectedSrcPart) {
  const started = Date.now();
  await page.getByTestId(noteTestId).click();
  await page.waitForFunction(
    (id) => document.querySelector(`[data-testid="${id}"]`)?.getAttribute('aria-pressed') === 'true',
    noteTestId,
    { timeout: 1000 },
  );
  const visualMs = Date.now() - started;
  await waitForPreview(
    page,
    (state) =>
      state &&
      !state.paused &&
      ((state.src || '').includes(expectedSrcPart) || (state.currentSrc || '').includes(expectedSrcPart)),
    `${noteTestId} audio start`,
    2000,
  );
  const audioMs = Date.now() - started;
  return { visualMs, audioMs };
}

async function makeJpeg(page, filePath) {
  const b64 = await page.evaluate(async () => {
    const canvas = document.createElement('canvas');
    canvas.width = 320;
    canvas.height = 320;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#7fa9d4';
    ctx.fillRect(0, 0, 320, 320);
    return canvas.toDataURL('image/jpeg', 0.9).split(',')[1];
  });
  fs.writeFileSync(filePath, Buffer.from(b64, 'base64'));
}

async function reachEdit(page, jpegPath) {
  await page.goto(`${BASE}/create`, { waitUntil: 'networkidle' });
  await page.getByTestId('upload-pick-stage').waitFor({ timeout: 10000 });
  await page.locator('[data-testid="upload-pick-stage"] input[type="file"]').first().setInputFiles(jpegPath);
  await page.getByTestId('upload-crop-stage').waitFor({ timeout: 10000 });
  await page.getByTestId('upload-next').click();
  await page.getByTestId('upload-edit-stage').waitFor({ timeout: 10000 });
}

async function openBgm(page, pickerId) {
  const picker = page.getByTestId(pickerId);
  const menu = picker.getByTestId(`${pickerId}-menu`);
  if ((await menu.count()) === 0) {
    await picker.getByTestId(`${pickerId}-trigger`).click();
  }
  await menu.waitFor();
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
    extraHTTPHeaders: { 'x-forwarded-for': `203.0.113.${(stamp % 200) + 20}` },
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
    email: `polish_${stamp}@example.com`,
    password: 'password12345',
    passwordConfirm: 'password12345',
    nickname: `pl${String(stamp).slice(-6)}`,
  });
  assert(registered.ok, `register ${JSON.stringify(registered.json)}`);

  const jpegPath = path.join(OUT, 'sample.jpg');
  await makeJpeg(page, jpegPath);

  console.log('1) edit-step dots stay visible in dark and light');
  await reachEdit(page, jpegPath);
  await page.waitForTimeout(250);
  for (const theme of ['dark', 'light']) {
    await setTheme(page, theme);
    await page.waitForTimeout(250);
    const dots = await page.evaluate(() => {
      const nodes = [...document.querySelectorAll('.upload-step-dots span')];
      const token = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
      return nodes.map((node) => ({
        on: node.classList.contains('on'),
        color: getComputedStyle(node).backgroundColor,
        bg: token,
      }));
    });
    assert(dots.length === 3, `${theme} three dots`);
    const inactive = dots.filter((dot) => !dot.on);
    const active = dots.find((dot) => dot.on);
    assert(inactive.length === 2, `${theme} two inactive dots`);
    assert(active, `${theme} active dot`);
    for (const dot of inactive) {
      const ratio = contrast(parseRgb(dot.color), parseRgb(dot.bg));
      assert(ratio >= 4.5, `${theme} inactive contrast ${ratio.toFixed(2)} ${dot.color} on ${dot.bg}`);
    }
    const boxes = await page.evaluate(() =>
      [...document.querySelectorAll('.upload-step-dots span')].map((node) => {
        const box = node.getBoundingClientRect();
        return { on: node.classList.contains('on'), w: box.width, h: box.height };
      }),
    );
    for (const box of boxes) {
      if (box.on) {
        assert(box.w >= 16 && box.w > box.h + 6, `${theme} active pill ${box.w}x${box.h}`);
      } else {
        assert(box.w >= 7.5 && box.h >= 7.5, `${theme} inactive size ${box.w}x${box.h}`);
      }
    }
    const activeRgb = parseRgb(active.color);
    if (theme === 'dark') {
      assert(activeRgb[0] === 200 && activeRgb[1] === 169 && activeRgb[2] === 138, `dark active ${active.color}`);
    } else {
      assert(activeRgb[0] === 17 && activeRgb[1] === 17 && activeRgb[2] === 17, `light active ${active.color}`);
    }
    await shot(page, `${theme}-edit-step-dots.png`);
  }

  console.log('2) 오늘의 한 줄 dropdown appends and refreshes');
  await setTheme(page, 'dark');
  await page.getByTestId('upload-next').click();
  await page.getByTestId('upload-caption-stage').waitFor({ timeout: 15000 });
  assert((await page.getByLabel('오늘의 한 줄', { exact: true }).count()) === 1, 'line field label');
  assert((await page.getByLabel('캡션', { exact: true }).count()) === 0, 'old caption label gone');
  assert((await page.getByPlaceholder('오늘의 한 줄 작성…').count()) === 1, 'line placeholder');
  assert((await page.locator('.caption-chip').count()) === 0, 'expanded chips gone');
  await page.getByTestId('caption-suggestions').waitFor();
  assert((await page.getByText('오늘의 한 줄 추천').count()) >= 1, 'recommend label');
  assert((await page.getByRole('button', { name: '다시 추천' }).count()) === 1, 'refresh stays');
  const trigger = page.getByTestId('caption-suggestions-trigger');
  await trigger.waitFor();
  const closedBox = await trigger.boundingBox();
  assert(closedBox && closedBox.height <= 52, `closed dropdown one line, height ${closedBox?.height}`);
  await page.getByTestId('caption-suggestions-menu').waitFor({ state: 'detached' }).catch(() => null);
  assert((await page.getByTestId('caption-suggestions-menu').count()) === 0, 'menu starts closed');

  await trigger.click();
  await page.getByTestId('caption-suggestions-menu').waitFor();
  await page.waitForTimeout(220);
  const chevron = await trigger.locator('svg').evaluate((svg) => {
    const box = svg.getBoundingClientRect();
    const path = svg.querySelector('path');
    const style = getComputedStyle(svg);
    return {
      w: box.width,
      h: box.height,
      d: path?.getAttribute('d') || '',
      stroke: path ? getComputedStyle(path).stroke : '',
      display: style.display,
      transform: style.transform,
    };
  });
  assert(Math.abs(chevron.w - 18) <= 1 && Math.abs(chevron.h - 18) <= 1, `caption chevron size ${chevron.w}x${chevron.h}`);
  assert(chevron.d === 'M7 10.5 12 15.5 17 10.5', `caption chevron path ${chevron.d}`);
  assert(chevron.display === 'block', `caption chevron display ${chevron.display}`);
  assert(chevron.transform === 'matrix(-1, 0, 0, -1, 0, 0)', `caption chevron transform ${chevron.transform}`);
  const first = (await page.getByTestId('caption-suggestion-0').innerText()).trim();
  assert(first.length > 0, 'first suggestion');
  await shot(page, 'dark-new-post-line-dropdown.png');
  await setTheme(page, 'light');
  await shot(page, 'light-new-post-line-dropdown.png');
  await setTheme(page, 'dark');

  await page.getByTestId('caption-suggestion-0').click();
  await page.getByTestId('caption-suggestions-menu').waitFor({ state: 'detached' });
  let line = await page.getByLabel('오늘의 한 줄', { exact: true }).inputValue();
  assert(line === first, `append first ${line}`);
  await trigger.click();
  await page.getByTestId('caption-suggestion-1').waitFor();
  const second = (await page.getByTestId('caption-suggestion-1').innerText()).trim();
  await page.getByTestId('caption-suggestion-1').click();
  line = await page.getByLabel('오늘의 한 줄', { exact: true }).inputValue();
  assert(line === `${first} ${second}`, `append second ${line}`);

  await page.getByRole('button', { name: '다시 추천' }).click();
  await page.waitForTimeout(400);
  await trigger.click();
  await page.getByTestId('caption-suggestion-0').waitFor();
  const refreshed = (await page.getByTestId('caption-suggestion-0').innerText()).trim();
  assert(refreshed.length > 0, 'refresh still lists suggestions');
  await page.keyboard.press('Escape');

  console.log('3) create BGM note selects the track and starts preview');
  await page.getByTestId('upload-bgm-picker').waitFor();
  await openBgm(page, 'upload-bgm-picker');
  await page.waitForTimeout(250);
  const createLatency = await measurePreviewStart(page, 'upload-bgm-preview-calm-piano', 'calm-piano');
  assert(createLatency.visualMs <= 250, `create visual ${createLatency.visualMs}ms`);
  assert(createLatency.audioMs <= 800, `create audio ${createLatency.audioMs}ms`);
  assert((await page.getByTestId('upload-bgm').getAttribute('data-bgm-track')) === 'calm-piano', 'create note selects piano');
  assert((await page.evaluate(() => localStorage.getItem('haru-lookback-bgm'))) === 'calm-piano', 'create note stores piano');
  assert((await page.getByTestId('upload-bgm-picker-menu').count()) === 1, 'create note keeps menu open');

  await page.getByTestId('upload-bgm-preview-calm-piano').click();
  await waitForPreview(page, (state) => !state || state.paused, 'create stop piano');
  assert((await page.getByTestId('upload-bgm').getAttribute('data-bgm-track')) === 'calm-piano', 'create second note tap keeps piano selected');
  await page.getByTestId('upload-bgm-track-calm-piano').click();
  await page.getByTestId('upload-bgm-picker-menu').waitFor({ state: 'detached' });
  await page.getByTestId('caption-suggestions-trigger').click();
  await page.getByTestId('caption-suggestions-menu').waitFor();
  await page.getByTestId('upload-bgm-picker-trigger').scrollIntoViewIfNeeded();
  const bgmReachable = await page.evaluate(() => {
    const trigger = document.querySelector('[data-testid="upload-bgm-picker-trigger"]');
    if (!trigger) return false;
    const box = trigger.getBoundingClientRect();
    const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
    return Boolean(hit && (trigger === hit || trigger.contains(hit)));
  });
  assert(bgmReachable, 'BGM trigger stays reachable while line dropdown is open');
  await page.getByTestId('upload-bgm-picker-trigger').click();
  await page.getByTestId('upload-bgm-picker-menu').waitFor();
  assert((await page.getByTestId('caption-suggestions-menu').count()) === 0, 'opening BGM closes line dropdown');
  await page.getByTestId('upload-bgm-picker-trigger').click();
  await page.getByTestId('upload-bgm-picker-menu').waitFor({ state: 'detached' });
  await page.getByTestId('caption-suggestions-trigger').click();
  await page.getByTestId('caption-suggestions-menu').waitFor();
  await page.getByTestId('upload-bgm-picker-trigger').click();
  await page.getByTestId('upload-bgm-picker-menu').waitFor();
  assert((await page.getByTestId('caption-suggestions-menu').count()) === 0, 'reopening BGM closes line dropdown');
  await page.getByTestId('upload-bgm-preview-music-box').click();
  await waitForPreview(
    page,
    (state) => state && !state.paused && ((state.src || '').includes('music-box') || (state.currentSrc || '').includes('music-box')),
    'create 오르골 note preview',
  );
  assert((await page.getByTestId('upload-bgm').getAttribute('data-bgm-track')) === 'music-box', 'create 오르골 note selects 오르골');
  assert((await page.evaluate(() => localStorage.getItem('haru-lookback-bgm'))) === 'music-box', 'create 오르골 note stores 오르골');
  assert((await page.getByTestId('upload-bgm-picker-menu').count()) === 1, 'create 오르골 note keeps menu open');
  await page.getByTestId('upload-bgm-track-bright-acoustic').scrollIntoViewIfNeeded();
  const menuCover = await page.evaluate(() => {
    const menu = document.querySelector('[data-testid="upload-bgm-picker-menu"]');
    const acoustic = document.querySelector('[data-testid="upload-bgm-track-bright-acoustic"]');
    if (!menu || !acoustic) return null;
    const acousticBox = acoustic.getBoundingClientRect();
    const topEl = document.elementFromPoint(
      acousticBox.left + acousticBox.width / 2,
      acousticBox.top + acousticBox.height / 2,
    );
    const labels = [...menu.querySelectorAll('[role="option"]')].map((row) => row.textContent || '');
    return {
      rows: menu.querySelectorAll('[role="option"]').length,
      labels,
      acousticVisible: Boolean(topEl && (acoustic === topEl || acoustic.contains(topEl))),
    };
  });
  assert(menuCover && menuCover.rows === 5, `create BGM menu rows ${JSON.stringify(menuCover)}`);
  assert(menuCover && menuCover.labels.some((label) => label.includes('어쿠스틱')), `missing 어쿠스틱 ${JSON.stringify(menuCover)}`);
  assert(menuCover && menuCover.acousticVisible, `어쿠스틱 not hittable ${JSON.stringify(menuCover)}`);
  const createPrevious = await rowStyle(page, 'upload-bgm-preview-calm-piano');
  const createSelected = await rowStyle(page, 'upload-bgm-preview-music-box');
  assert(createPrevious?.selected === 'false' && !createPrevious.active, `create piano deselected ${JSON.stringify(createPrevious)}`);
  assert(createSelected?.selected === 'true' && createSelected.active, `create 오르골 selected ${JSON.stringify(createSelected)}`);
  assert(createSelected?.previewing === 'true' && createSelected.noteOn, 'create 오르골 note emphasized');
  assert(createSelected.rowShadow !== 'none', 'create selected row keeps border');
  assert(createPrevious.rowShadow === 'none', `create previous row must not look selected ${createPrevious.rowShadow}`);
  assert(createSelected.noteShadow !== 'none', 'create preview note has border');
  await page.getByTestId('upload-bgm-picker-menu').scrollIntoViewIfNeeded();
  await shot(page, 'dark-create-bgm-select-vs-preview.png');
  await setTheme(page, 'light');
  await page.getByTestId('upload-bgm-picker-menu').scrollIntoViewIfNeeded();
  await shot(page, 'light-create-bgm-select-vs-preview.png');
  await page.getByTestId('upload-bgm-picker-trigger').click();

  console.log('4) Memories note selects the track and starts preview');
  const seeded = await page.evaluate(async () => {
    const res = await fetch('/api/e2e/seed-lookback', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ days: 3 }),
    });
    return { ok: res.ok, status: res.status };
  });
  assert(seeded.ok, `seed ${seeded.status}`);
  await page.goto(`${BASE}/lookback`, { waitUntil: 'networkidle' });
  await page.getByTestId('lookback-bgm-picker').waitFor({ timeout: 15000 });
  await setTheme(page, 'dark');
  await openBgm(page, 'lookback-bgm-picker');
  await page.getByTestId('lookback-bgm-track-calm-piano').click();
  await page.getByTestId('lookback-bgm-picker-menu').waitFor({ state: 'detached' });
  await openBgm(page, 'lookback-bgm-picker');
  await page.waitForTimeout(250);
  const lookbackLatency = await measurePreviewStart(page, 'lookback-bgm-preview-music-box', 'music-box');
  assert(lookbackLatency.visualMs <= 250, `lookback visual ${lookbackLatency.visualMs}ms`);
  assert(lookbackLatency.audioMs <= 800, `lookback audio ${lookbackLatency.audioMs}ms`);
  assert((await page.getByTestId('lookback-stage').getAttribute('data-bgm-track')) === 'music-box', 'lookback 오르골 note selects 오르골');
  assert((await page.evaluate(() => localStorage.getItem('haru-lookback-bgm'))) === 'music-box', 'lookback 오르골 note stores 오르골');
  assert((await page.getByTestId('lookback-bgm-picker-menu').count()) === 1, 'lookback note keeps menu open');

  const lookbackPrevious = await rowStyle(page, 'lookback-bgm-preview-calm-piano');
  const lookbackSelected = await rowStyle(page, 'lookback-bgm-preview-music-box');
  assert(lookbackPrevious?.selected === 'false' && !lookbackPrevious.active, `lookback previous deselected ${JSON.stringify(lookbackPrevious)}`);
  assert(lookbackSelected?.selected === 'true' && lookbackSelected.active, `lookback 오르골 selected ${JSON.stringify(lookbackSelected)}`);
  assert(lookbackSelected?.previewing === 'true' && lookbackSelected.noteOn, 'lookback 오르골 note on');
  assert(lookbackSelected.rowShadow !== 'none', 'lookback selected border');
  assert(lookbackPrevious.rowShadow === 'none', `lookback previous row must not look selected ${lookbackPrevious.rowShadow}`);
  await shot(page, 'dark-lookback-bgm-select-vs-preview.png');
  await setTheme(page, 'light');
  await page.waitForTimeout(250);
  await shot(page, 'light-lookback-bgm-select-vs-preview.png');

  console.log(
    `CREATE LOOKBACK POLISH E2E OK createVisual=${createLatency.visualMs} createAudio=${createLatency.audioMs} lookbackVisual=${lookbackLatency.visualMs} lookbackAudio=${lookbackLatency.audioMs}`,
  );
} finally {
  await browser.close();
}
