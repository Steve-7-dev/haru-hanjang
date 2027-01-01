/**
 * Memories BGM picker: five tracks, switch while paused/playing, persist choice.
 * Usage: E2E_SEED=1 npm run start
 *        BASE_URL=http://127.0.0.1:3000 node scripts/lookback-bgm-picker-e2e.mjs
 */
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const BASE = (process.env.BASE_URL || 'http://127.0.0.1:3000').replace(/\/$/, '');
const OUT = process.env.SHOT_DIR || '/opt/cursor/artifacts/lookback-bgm-picker';
const VIEWPORT = { width: 390, height: 844 };
const stamp = Date.now();
fs.mkdirSync(OUT, { recursive: true });

const TRACKS = [
  { id: 'soft-day', label: '기본', src: '/audio/lookback-bgm' },
  { id: 'calm-piano', label: '피아노', src: '/audio/lookback-bgm?track=calm-piano' },
  { id: 'bright-acoustic', label: '어쿠스틱', src: '/audio/lookback-bgm?track=bright-acoustic' },
  { id: 'chill-lofi', label: '로파이', src: '/audio/lookback-bgm?track=chill-lofi' },
  { id: 'music-box', label: '오르골', src: '/audio/lookback-bgm?track=music-box' },
];

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

async function audioState(page, selector = '.lookback-stage audio') {
  return page.evaluate((sel) => {
    const nodes = [...document.querySelectorAll(sel)];
    return nodes.map((audio) => ({
      src: audio.getAttribute('src') || audio.src,
      paused: audio.paused,
      muted: audio.muted,
      volume: audio.volume,
      currentSrc: audio.currentSrc,
    }));
  }, selector);
}

function playingSrc(states) {
  const live = states.filter((item) => !item.paused);
  return live.map((item) => item.currentSrc || item.src);
}

async function waitForAttr(page, testId, name, value, timeout = 8000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    const current = await page.getByTestId(testId).getAttribute(name);
    if (current === value) return;
    await page.waitForTimeout(50);
  }
  const current = await page.getByTestId(testId).getAttribute(name);
  throw new Error(`${testId} ${name}=${current} expected ${value}`);
}

async function openDropdown(scope, pickerId) {
  const picker = scope.getByTestId(pickerId).first();
  const menu = picker.getByTestId(`${pickerId}-menu`);
  if ((await menu.count()) === 0) {
    await picker.getByTestId(`${pickerId}-trigger`).click();
  }
  await menu.waitFor();
  return picker;
}

async function chooseTrack(scope, pickerId, optionPrefix, trackId) {
  await openDropdown(scope, pickerId);
  await scope.getByTestId(`${optionPrefix}${trackId}`).first().click();
  await scope.getByTestId(`${pickerId}-menu`).first().waitFor({ state: 'detached' });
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
    };
  });
}

async function waitForPreview(page, predicate, message, timeout = 8000) {
  const start = Date.now();
  let current = await previewState(page);
  while (Date.now() - start < timeout) {
    current = await previewState(page);
    if (predicate(current)) return current;
    await page.waitForTimeout(50);
  }
  throw new Error(`${message}: ${JSON.stringify(current)}`);
}

async function assertDropdownLists(scope, pickerId, optionPrefix, previewPrefix, selectedId, labelPrefix) {
  const picker = await openDropdown(scope, pickerId);
  const triggerText = (await picker.getByTestId(`${pickerId}-trigger`).innerText()).trim();
  const selected = TRACKS.find((track) => track.id === selectedId);
  assert(triggerText.includes(selected.label), `${labelPrefix} trigger ${triggerText}`);
  for (const track of TRACKS) {
    const option = picker.getByTestId(`${optionPrefix}${track.id}`);
    assert((await option.innerText()).trim().includes(track.label), `${labelPrefix} ${track.id} label`);
    const row = option.locator('xpath=ancestor::*[@role="option"][1]');
    const aria = await row.getAttribute('aria-selected');
    assert(
      aria === (track.id === selectedId ? 'true' : 'false'),
      `${labelPrefix} ${track.id} aria-selected=${aria}`,
    );
    const note = picker.getByTestId(`${previewPrefix}${track.id}`);
    assert((await note.innerText()).includes('🎵'), `${labelPrefix} ${track.id} note`);
  }
  assert((await picker.getByRole('option').count()) === 5, `${labelPrefix} five options`);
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

  console.log('1) audio routes serve five CC0 loops');
  for (const track of TRACKS) {
    const res = await fetch(`${BASE}${track.src}`);
    assert(res.ok, `${track.id} ${res.status}`);
    assert((res.headers.get('content-type') || '').includes('audio/mp4'), `${track.id} content-type`);
    const buf = Buffer.from(await res.arrayBuffer());
    assert(buf.length > 20000, `${track.id} too small: ${buf.length}`);
  }
  const missing = await fetch(`${BASE}/audio/lookback-bgm?track=not-a-track`);
  assert(missing.status === 404, `unknown track should 404, got ${missing.status}`);

  await page.goto(`${BASE}/login`, { waitUntil: 'networkidle' });
  const registered = await page.evaluate(async (body) => {
    const res = await fetch('/api/auth/register', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    return { ok: res.ok, json: await res.json() };
  }, {
    email: `bgm_${stamp}@example.com`,
    password: 'password12345',
    passwordConfirm: 'password12345',
    nickname: `bgm${String(stamp).slice(-6)}`,
  });
  assert(registered.ok, `register ${JSON.stringify(registered.json)}`);

  const seeded = await page.evaluate(async () => {
    const res = await fetch('/api/e2e/seed-lookback', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ days: 3 }),
    });
    return { ok: res.ok, status: res.status, json: await res.json().catch(() => ({})) };
  });
  assert(seeded.ok, `seed ${seeded.status} ${JSON.stringify(seeded.json)}`);

  await page.goto(`${BASE}/lookback`, { waitUntil: 'networkidle' });
  await page.getByTestId('lookback-stage').waitFor({ timeout: 20000 });
  await page.getByTestId('lookback-bgm-picker').waitFor();

  console.log('2) dropdown lists five tracks and defaults to 기본');
  await assertDropdownLists(page, 'lookback-bgm-picker', 'lookback-bgm-track-', 'lookback-bgm-preview-', 'soft-day', 'lookback');
  assert(
    (await page.evaluate(() => localStorage.getItem('haru-lookback-bgm'))) == null,
    'nothing stored yet',
  );
  assert((await page.getByTestId('lookback-stage').getAttribute('data-bgm-track')) === 'soft-day', 'default data attr');

  const volumes = await audioState(page);
  assert(volumes.length === 2, 'two audio elements for crossfade');
  assert(volumes.every((item) => Math.abs(item.volume - 0.18) < 0.001), `default volume ${JSON.stringify(volumes)}`);
  assert(volumes.every((item) => item.paused), 'paused before tap');

  console.log('3) switching while paused only changes selection');
  await chooseTrack(page, 'lookback-bgm-picker', 'lookback-bgm-track-', 'calm-piano');
  await waitForAttr(page, 'lookback-stage', 'data-bgm-track', 'calm-piano');
  let states = await audioState(page);
  assert(states.every((item) => item.paused), `paused switch started playback: ${JSON.stringify(states)}`);
  assert(
    states.some((item) => (item.src || '').includes('calm-piano') || (item.currentSrc || '').includes('calm-piano')),
    `paused switch src ${JSON.stringify(states)}`,
  );
  assert((await page.evaluate(() => localStorage.getItem('haru-lookback-bgm'))) === 'calm-piano', 'stored piano');
  assert((await page.getByTestId('lookback-stage').getAttribute('data-bgm-playing')) === 'false', 'still not playing');
  assert(
    (await page.getByTestId('lookback-bgm-picker-trigger').innerText()).trim().includes('피아노'),
    'trigger shows 피아노',
  );

  console.log('3b) row note selects the track, plays, switches, stops, and leaves the dropdown open');
  await openDropdown(page, 'lookback-bgm-picker');
  await page.getByTestId('lookback-bgm-preview-calm-piano').click();
  await page.getByTestId('lookback-bgm-picker-menu').waitFor();
  let preview = await waitForPreview(
    page,
    (state) => state && !state.paused && ((state.src || '').includes('calm-piano') || (state.currentSrc || '').includes('calm-piano')),
    'lookback piano preview',
  );
  assert(Math.abs(preview.volume - 0.18) < 0.001, `preview volume ${JSON.stringify(preview)}`);
  assert(
    (await page.getByTestId('lookback-bgm-preview-calm-piano').getAttribute('aria-pressed')) === 'true',
    'piano preview pressed',
  );
  assert(
    (await page.locator('[data-testid="lookback-bgm-preview-calm-piano"]').locator('xpath=ancestor::*[@role="option"][1]').getAttribute('data-previewing')) === 'true',
    'piano row previewing',
  );
  assert((await page.getByTestId('lookback-stage').getAttribute('data-bgm-track')) === 'calm-piano', 'note on the selected track keeps piano');
  assert((await page.evaluate(() => localStorage.getItem('haru-lookback-bgm'))) === 'calm-piano', 'note on the selected track keeps stored piano');

  await page.getByTestId('lookback-bgm-preview-chill-lofi').click();
  await page.getByTestId('lookback-bgm-picker-menu').waitFor();
  preview = await waitForPreview(
    page,
    (state) => state && !state.paused && ((state.src || '').includes('chill-lofi') || (state.currentSrc || '').includes('chill-lofi')),
    'lookback lofi preview switch',
  );
  assert(
    (await page.locator('[data-testid="lookback-bgm-preview-chill-lofi"]').locator('xpath=ancestor::*[@role="option"][1]').getAttribute('data-previewing')) === 'true',
    'lofi row previewing',
  );
  assert((await page.getByTestId('lookback-stage').getAttribute('data-bgm-track')) === 'chill-lofi', 'lofi note selects lofi');
  assert((await page.evaluate(() => localStorage.getItem('haru-lookback-bgm'))) === 'chill-lofi', 'lofi note stores lofi');

  await page.getByTestId('lookback-bgm-preview-chill-lofi').click();
  await waitForPreview(page, (state) => !state || state.paused, 'lookback preview stop');
  await page.getByTestId('lookback-bgm-picker-menu').waitFor();
  assert((await page.getByTestId('lookback-stage').getAttribute('data-bgm-track')) === 'chill-lofi', 'second note tap keeps lofi selected');

  await page.getByTestId('lookback-bgm-preview-music-box').click();
  await waitForPreview(
    page,
    (state) => state && !state.paused && ((state.src || '').includes('music-box') || (state.currentSrc || '').includes('music-box')),
    'lookback music box preview',
  );
  assert((await page.getByTestId('lookback-stage').getAttribute('data-bgm-track')) === 'music-box', 'music box note selects 오르골');
  await page.getByTestId('lookback-bgm-picker-trigger').click();
  await page.getByTestId('lookback-bgm-picker-menu').waitFor({ state: 'detached' });
  await waitForPreview(page, (state) => !state || state.paused, 'lookback close stops preview');
  assert((await page.getByTestId('lookback-stage').getAttribute('data-bgm-track')) === 'music-box', 'close keeps 오르골 selected');
  await chooseTrack(page, 'lookback-bgm-picker', 'lookback-bgm-track-', 'calm-piano');
  await waitForAttr(page, 'lookback-stage', 'data-bgm-track', 'calm-piano');

  console.log('4) play, then switch while playing crossfades to the new track');
  await page.getByTestId('lookback-bgm-toggle').click();
  await waitForAttr(page, 'lookback-stage', 'data-bgm-playing', 'true');
  states = await audioState(page);
  assert(playingSrc(states).some((src) => src.includes('calm-piano')), `piano playing ${JSON.stringify(states)}`);

  await chooseTrack(page, 'lookback-bgm-picker', 'lookback-bgm-track-', 'chill-lofi');
  await waitForAttr(page, 'lookback-stage', 'data-bgm-track', 'chill-lofi');
  await page.waitForTimeout(700);
  states = await audioState(page);
  const live = playingSrc(states);
  assert(live.length >= 1, `expected playback after switch ${JSON.stringify(states)}`);
  assert(live.every((src) => src.includes('chill-lofi')), `playing src after crossfade ${JSON.stringify(states)}`);
  assert((await page.getByTestId('lookback-stage').getAttribute('data-bgm-playing')) === 'true', 'still playing');
  assert((await page.evaluate(() => localStorage.getItem('haru-lookback-bgm'))) === 'chill-lofi', 'stored lofi');

  console.log('4b) row preview stops slideshow BGM and does not overlap');
  await openDropdown(page, 'lookback-bgm-picker');
  await page.getByTestId('lookback-bgm-preview-music-box').click();
  await waitForPreview(
    page,
    (state) => state && !state.paused && ((state.src || '').includes('music-box') || (state.currentSrc || '').includes('music-box')),
    'lookback preview over slideshow',
  );
  await waitForAttr(page, 'lookback-stage', 'data-bgm-playing', 'false');
  states = await audioState(page);
  assert(states.every((item) => item.paused), `slideshow still playing during preview ${JSON.stringify(states)}`);
  await page.getByTestId('lookback-bgm-toggle').click();
  await page.getByTestId('lookback-bgm-picker-menu').waitFor({ state: 'detached' });
  await waitForAttr(page, 'lookback-stage', 'data-bgm-playing', 'true');
  await waitForPreview(page, (state) => !state || state.paused, 'slideshow start stops preview');
  await chooseTrack(page, 'lookback-bgm-picker', 'lookback-bgm-track-', 'chill-lofi');
  await waitForAttr(page, 'lookback-stage', 'data-bgm-track', 'chill-lofi');

  console.log('5) mute still works while playing');
  await page.getByTestId('lookback-bgm-toggle').click();
  states = await audioState(page);
  assert(states.filter((item) => !item.paused).every((item) => item.muted), `muted playback ${JSON.stringify(states)}`);
  await page.getByTestId('lookback-bgm-toggle').click();
  states = await audioState(page);
  assert(states.some((item) => !item.muted && !item.paused), `unmuted playback ${JSON.stringify(states)}`);

  console.log('6) choice persists across reload');
  await page.reload({ waitUntil: 'networkidle' });
  await page.getByTestId('lookback-bgm-picker').waitFor();
  await assertDropdownLists(page, 'lookback-bgm-picker', 'lookback-bgm-track-', 'lookback-bgm-preview-', 'chill-lofi', 'lookback reload');
  assert((await page.getByTestId('lookback-stage').getAttribute('data-bgm-track')) === 'chill-lofi', 'reload data attr');
  states = await audioState(page);
  assert(states.every((item) => item.paused), 'reload does not autoplay');
  assert(
    states.some((item) => (item.src || '').includes('chill-lofi') || (item.currentSrc || '').includes('chill-lofi')),
    `reload src ${JSON.stringify(states)}`,
  );
  await page.getByTestId('lookback-bgm-picker-trigger').click();

  console.log('7) date-range slideshow keeps the stored track');
  assert((await page.getByTestId('memories-recap-play').count()) === 0, 'month recap picker gone');
  assert((await page.getByTestId('lookback-periods').count()) === 0, 'period tabs gone');
  await page.getByTestId('lookback-range').waitFor();
  await assertDropdownLists(page, 'lookback-bgm-picker', 'lookback-bgm-track-', 'lookback-bgm-preview-', 'chill-lofi', 'range');
  const start = page.getByTestId('lookback-start');
  const currentStart = await start.inputValue();
  await start.fill(currentStart);
  await page.getByTestId('lookback-bgm-picker').waitFor();
  assert((await page.getByTestId('lookback-stage').getAttribute('data-bgm-track')) === 'chill-lofi', 'range rebuild keeps lofi');

  console.log('8) create screen lists five tracks and defaults to 기본');
  const jpegPath = path.join(OUT, 'sample.jpg');
  const b64 = await page.evaluate(async () => {
    const canvas = document.createElement('canvas');
    canvas.width = 320;
    canvas.height = 320;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#7fa9d4';
    ctx.fillRect(0, 0, 320, 320);
    return canvas.toDataURL('image/jpeg', 0.9).split(',')[1];
  });
  fs.writeFileSync(jpegPath, Buffer.from(b64, 'base64'));
  const uploader = await context.newPage();
  await uploader.goto(`${BASE}/login`, { waitUntil: 'networkidle' });
  const registeredUploader = await uploader.evaluate(async (body) => {
    const res = await fetch('/api/auth/register', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    return { ok: res.ok, json: await res.json() };
  }, {
    email: `bgm_up_${stamp}@example.com`,
    password: 'password12345',
    passwordConfirm: 'password12345',
    nickname: `up${String(stamp).slice(-6)}`,
  });
  assert(registeredUploader.ok, `uploader register ${JSON.stringify(registeredUploader.json)}`);
  await uploader.evaluate(() => localStorage.removeItem('haru-lookback-bgm'));
  await uploader.goto(`${BASE}/create`, { waitUntil: 'networkidle' });
  await uploader.getByTestId('upload-pick-stage').waitFor({ timeout: 10000 });
  await uploader.locator('[data-testid="upload-pick-stage"] input[type="file"]').first().setInputFiles(jpegPath);
  await uploader.getByTestId('upload-crop-stage').waitFor({ timeout: 10000 });
  await uploader.getByTestId('upload-next').click();
  await uploader.getByTestId('upload-edit-stage').waitFor({ timeout: 10000 });
  await uploader.getByTestId('upload-next').click();
  await uploader.getByTestId('upload-bgm-picker').waitFor({ timeout: 15000 });
  await assertDropdownLists(uploader, 'upload-bgm-picker', 'upload-bgm-track-', 'upload-bgm-preview-', 'soft-day', 'create');
  assert((await uploader.getByTestId('upload-bgm').getAttribute('data-bgm-track')) === 'soft-day', 'create default data attr');
  let uploadStates = await audioState(uploader, '[data-testid="upload-bgm"] audio');
  assert(uploadStates.length === 2, 'create two audio elements for crossfade');
  assert(uploadStates.every((item) => item.paused), 'create paused before preview');
  assert(
    uploadStates.every((item) => Math.abs(item.volume - 0.18) < 0.001),
    `create default volume ${JSON.stringify(uploadStates)}`,
  );

  console.log('8b) create row note selects, plays, switches, and stops without closing');
  await openDropdown(uploader, 'upload-bgm-picker');
  await uploader.getByTestId('upload-bgm-preview-calm-piano').click();
  await uploader.getByTestId('upload-bgm-picker-menu').waitFor();
  let createPreview = await waitForPreview(
    uploader,
    (state) => state && !state.paused && ((state.src || '').includes('calm-piano') || (state.currentSrc || '').includes('calm-piano')),
    'create piano preview',
  );
  assert(Math.abs(createPreview.volume - 0.18) < 0.001, `create preview volume ${JSON.stringify(createPreview)}`);
  assert((await uploader.getByTestId('upload-bgm').getAttribute('data-bgm-track')) === 'calm-piano', 'create piano note selects piano');
  assert((await uploader.evaluate(() => localStorage.getItem('haru-lookback-bgm'))) === 'calm-piano', 'create piano note stores piano');
  uploadStates = await audioState(uploader, '[data-testid="upload-bgm"] audio');
  assert(uploadStates.every((item) => item.paused), `create card audio overlapped preview ${JSON.stringify(uploadStates)}`);

  await uploader.getByTestId('upload-bgm-preview-music-box').click();
  await uploader.getByTestId('upload-bgm-picker-menu').waitFor();
  await waitForPreview(
    uploader,
    (state) => state && !state.paused && ((state.src || '').includes('music-box') || (state.currentSrc || '').includes('music-box')),
    'create music box preview switch',
  );
  assert((await uploader.getByTestId('upload-bgm').getAttribute('data-bgm-track')) === 'music-box', 'create music box note selects 오르골');
  await uploader.getByTestId('upload-bgm-preview-music-box').click();
  await waitForPreview(uploader, (state) => !state || state.paused, 'create preview stop');
  assert((await uploader.getByTestId('upload-bgm').getAttribute('data-bgm-track')) === 'music-box', 'create second note tap keeps 오르골 selected');
  await uploader.getByTestId('upload-bgm-picker-trigger').click();
  await uploader.getByTestId('upload-bgm-picker-menu').waitFor({ state: 'detached' });

  console.log('9) create switching while paused only changes selection');
  await chooseTrack(uploader, 'upload-bgm-picker', 'upload-bgm-track-', 'calm-piano');
  await waitForAttr(uploader, 'upload-bgm', 'data-bgm-track', 'calm-piano');
  uploadStates = await audioState(uploader, '[data-testid="upload-bgm"] audio');
  assert(uploadStates.every((item) => item.paused), `create paused switch started playback: ${JSON.stringify(uploadStates)}`);
  assert(
    uploadStates.some((item) => (item.src || '').includes('calm-piano') || (item.currentSrc || '').includes('calm-piano')),
    `create paused switch src ${JSON.stringify(uploadStates)}`,
  );
  assert((await uploader.evaluate(() => localStorage.getItem('haru-lookback-bgm'))) === 'calm-piano', 'create stored piano');
  assert((await uploader.getByTestId('upload-bgm').getAttribute('data-bgm-playing')) === 'false', 'create still not playing');
  assert(
    (await uploader.getByTestId('upload-bgm-picker-trigger').innerText()).trim().includes('피아노'),
    'create trigger shows 피아노',
  );

  console.log('10) create preview, then row preview switch, then select stops preview');
  await uploader.getByTestId('upload-bgm-preview').click();
  await waitForAttr(uploader, 'upload-bgm', 'data-bgm-playing', 'true');
  await waitForPreview(
    uploader,
    (state) => state && !state.paused && ((state.src || '').includes('calm-piano') || (state.currentSrc || '').includes('calm-piano')),
    'create card preview plays selected piano',
  );
  uploadStates = await audioState(uploader, '[data-testid="upload-bgm"] audio');
  assert(uploadStates.every((item) => item.paused), `create dual audio overlapped card preview ${JSON.stringify(uploadStates)}`);

  await openDropdown(uploader, 'upload-bgm-picker');
  await uploader.getByTestId('upload-bgm-preview-chill-lofi').click();
  await uploader.getByTestId('upload-bgm-picker-menu').waitFor();
  await waitForPreview(
    uploader,
    (state) => state && !state.paused && ((state.src || '').includes('chill-lofi') || (state.currentSrc || '').includes('chill-lofi')),
    'create row preview switches from card preview',
  );
  assert((await uploader.getByTestId('upload-bgm').getAttribute('data-bgm-track')) === 'chill-lofi', 'create lofi note selects lofi');
  assert((await uploader.evaluate(() => localStorage.getItem('haru-lookback-bgm'))) === 'chill-lofi', 'create lofi note stores lofi');

  await chooseTrack(uploader, 'upload-bgm-picker', 'upload-bgm-track-', 'chill-lofi');
  await waitForAttr(uploader, 'upload-bgm', 'data-bgm-track', 'chill-lofi');
  await waitForPreview(uploader, (state) => !state || state.paused, 'create select stops preview');
  assert((await uploader.getByTestId('upload-bgm').getAttribute('data-bgm-playing')) === 'false', 'create preview stopped after select');
  assert((await uploader.evaluate(() => localStorage.getItem('haru-lookback-bgm'))) === 'chill-lofi', 'create stored lofi');

  console.log('11) create choice persists and stays in sync with Memories');
  await uploader.goto(`${BASE}/create`, { waitUntil: 'networkidle' });
  await uploader.getByTestId('upload-pick-stage').waitFor({ timeout: 10000 });
  await uploader.locator('[data-testid="upload-pick-stage"] input[type="file"]').first().setInputFiles(jpegPath);
  await uploader.getByTestId('upload-crop-stage').waitFor({ timeout: 10000 });
  await uploader.getByTestId('upload-next').click();
  await uploader.getByTestId('upload-edit-stage').waitFor({ timeout: 10000 });
  await uploader.getByTestId('upload-next').click();
  await uploader.getByTestId('upload-bgm-picker').waitFor({ timeout: 15000 });
  await assertDropdownLists(uploader, 'upload-bgm-picker', 'upload-bgm-track-', 'upload-bgm-preview-', 'chill-lofi', 'create reload');
  uploadStates = await audioState(uploader, '[data-testid="upload-bgm"] audio');
  assert(uploadStates.every((item) => item.paused), 'create reload does not autoplay');

  console.log('12) create dark and light picker screenshots');
  for (const theme of ['dark', 'light']) {
    await uploader.evaluate((next) => {
      localStorage.setItem('haru-theme', next);
      document.documentElement.setAttribute('data-theme', next);
      document.documentElement.style.colorScheme = next;
    }, theme);
    await openDropdown(uploader, 'upload-bgm-picker');
    await uploader.getByTestId('upload-bgm-picker-menu').scrollIntoViewIfNeeded();
    await uploader.screenshot({ path: path.join(OUT, `create-${theme}-picker.png`), fullPage: false });
  }

  const uploaderSeed = await uploader.evaluate(async () => {
    const res = await fetch('/api/e2e/seed-lookback', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ days: 3 }),
    });
    return { ok: res.ok, status: res.status };
  });
  assert(uploaderSeed.ok, `uploader seed ${uploaderSeed.status}`);
  await uploader.goto(`${BASE}/lookback`, { waitUntil: 'networkidle' });
  await uploader.getByTestId('lookback-bgm-picker').waitFor({ timeout: 15000 });
  await assertDropdownLists(uploader, 'lookback-bgm-picker', 'lookback-bgm-track-', 'lookback-bgm-preview-', 'chill-lofi', 'lookback after create');
  assert(
    (await uploader.getByTestId('lookback-bgm-picker-trigger').innerText()).trim().includes('로파이'),
    'lookback trigger shows create-selected lofi',
  );

  await uploader.close();

  console.log('13) lookback dark and light picker screenshots');
  await page.getByTestId('lookback-bgm-picker').waitFor();
  for (const theme of ['dark', 'light']) {
    await page.evaluate((next) => {
      localStorage.setItem('haru-theme', next);
      document.documentElement.setAttribute('data-theme', next);
      document.documentElement.style.colorScheme = next;
    }, theme);
    await openDropdown(page, 'lookback-bgm-picker');
    await page.getByTestId('lookback-bgm-picker-menu').scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(OUT, `${theme}-picker.png`), fullPage: false });
  }

  console.log('LOOKBACK BGM PICKER E2E OK');
} finally {
  await browser.close();
}
