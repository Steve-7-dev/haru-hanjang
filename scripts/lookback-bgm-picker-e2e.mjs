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
  const picker = page.getByTestId('lookback-bgm-picker');
  await picker.waitFor();

  console.log('2) picker lists five tracks and defaults to 기본');
  for (const track of TRACKS) {
    const chip = page.getByTestId(`lookback-bgm-track-${track.id}`);
    assert((await chip.innerText()).trim() === track.label, `${track.id} label`);
  }
  assert((await picker.getByRole('radio').count()) === 5, 'five radios');
  assert(
    (await page.getByTestId('lookback-bgm-track-soft-day').getAttribute('aria-checked')) === 'true',
    'default track selected',
  );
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
  await page.getByTestId('lookback-bgm-track-calm-piano').click();
  await waitForAttr(page, 'lookback-stage', 'data-bgm-track', 'calm-piano');
  let states = await audioState(page);
  assert(states.every((item) => item.paused), `paused switch started playback: ${JSON.stringify(states)}`);
  assert(
    states.some((item) => (item.src || '').includes('calm-piano') || (item.currentSrc || '').includes('calm-piano')),
    `paused switch src ${JSON.stringify(states)}`,
  );
  assert((await page.evaluate(() => localStorage.getItem('haru-lookback-bgm'))) === 'calm-piano', 'stored piano');
  assert((await page.getByTestId('lookback-stage').getAttribute('data-bgm-playing')) === 'false', 'still not playing');

  console.log('4) play, then switch while playing crossfades to the new track');
  await page.getByTestId('lookback-bgm-toggle').click();
  await waitForAttr(page, 'lookback-stage', 'data-bgm-playing', 'true');
  states = await audioState(page);
  assert(playingSrc(states).some((src) => src.includes('calm-piano')), `piano playing ${JSON.stringify(states)}`);

  await page.getByTestId('lookback-bgm-track-chill-lofi').click();
  await waitForAttr(page, 'lookback-stage', 'data-bgm-track', 'chill-lofi');
  await page.waitForTimeout(700);
  states = await audioState(page);
  const live = playingSrc(states);
  assert(live.length >= 1, `expected playback after switch ${JSON.stringify(states)}`);
  assert(live.every((src) => src.includes('chill-lofi')), `playing src after crossfade ${JSON.stringify(states)}`);
  assert((await page.getByTestId('lookback-stage').getAttribute('data-bgm-playing')) === 'true', 'still playing');
  assert((await page.evaluate(() => localStorage.getItem('haru-lookback-bgm'))) === 'chill-lofi', 'stored lofi');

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
  assert(
    (await page.getByTestId('lookback-bgm-track-chill-lofi').getAttribute('aria-checked')) === 'true',
    'lofi still selected after reload',
  );
  assert((await page.getByTestId('lookback-stage').getAttribute('data-bgm-track')) === 'chill-lofi', 'reload data attr');
  states = await audioState(page);
  assert(states.every((item) => item.paused), 'reload does not autoplay');
  assert(
    states.some((item) => (item.src || '').includes('chill-lofi') || (item.currentSrc || '').includes('chill-lofi')),
    `reload src ${JSON.stringify(states)}`,
  );

  console.log('7) recap slideshow uses the same picker and stored track');
  const recapPlay = page.getByTestId('memories-recap-play');
  await recapPlay.waitFor();
  await recapPlay.click();
  const recapPicker = page.getByTestId('lookback-bgm-picker').first();
  await recapPicker.waitFor();
  assert(
    (await recapPicker.getByTestId('lookback-bgm-track-chill-lofi').getAttribute('aria-checked')) === 'true',
    'recap picker keeps stored lofi',
  );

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
  for (const track of TRACKS) {
    const chip = uploader.getByTestId(`upload-bgm-track-${track.id}`);
    assert((await chip.innerText()).trim() === track.label, `create ${track.id} label`);
  }
  assert((await uploader.getByTestId('upload-bgm-picker').getByRole('radio').count()) === 5, 'create five radios');
  assert(
    (await uploader.getByTestId('upload-bgm-track-soft-day').getAttribute('aria-checked')) === 'true',
    'create default track selected',
  );
  assert((await uploader.getByTestId('upload-bgm').getAttribute('data-bgm-track')) === 'soft-day', 'create default data attr');
  let uploadStates = await audioState(uploader, '[data-testid="upload-bgm"] audio');
  assert(uploadStates.length === 2, 'create two audio elements for crossfade');
  assert(uploadStates.every((item) => item.paused), 'create paused before preview');
  assert(
    uploadStates.every((item) => Math.abs(item.volume - 0.18) < 0.001),
    `create default volume ${JSON.stringify(uploadStates)}`,
  );

  console.log('9) create switching while paused only changes selection');
  await uploader.getByTestId('upload-bgm-track-calm-piano').click();
  await waitForAttr(uploader, 'upload-bgm', 'data-bgm-track', 'calm-piano');
  uploadStates = await audioState(uploader, '[data-testid="upload-bgm"] audio');
  assert(uploadStates.every((item) => item.paused), `create paused switch started playback: ${JSON.stringify(uploadStates)}`);
  assert(
    uploadStates.some((item) => (item.src || '').includes('calm-piano') || (item.currentSrc || '').includes('calm-piano')),
    `create paused switch src ${JSON.stringify(uploadStates)}`,
  );
  assert((await uploader.evaluate(() => localStorage.getItem('haru-lookback-bgm'))) === 'calm-piano', 'create stored piano');
  assert((await uploader.getByTestId('upload-bgm').getAttribute('data-bgm-playing')) === 'false', 'create still not playing');

  console.log('10) create play, then switch while playing crossfades');
  await uploader.getByTestId('upload-bgm-preview').click();
  await waitForAttr(uploader, 'upload-bgm', 'data-bgm-playing', 'true');
  uploadStates = await audioState(uploader, '[data-testid="upload-bgm"] audio');
  assert(playingSrc(uploadStates).some((src) => src.includes('calm-piano')), `create piano playing ${JSON.stringify(uploadStates)}`);

  await uploader.getByTestId('upload-bgm-track-chill-lofi').click();
  await waitForAttr(uploader, 'upload-bgm', 'data-bgm-track', 'chill-lofi');
  await uploader.waitForTimeout(700);
  uploadStates = await audioState(uploader, '[data-testid="upload-bgm"] audio');
  const uploadLive = playingSrc(uploadStates);
  assert(uploadLive.length >= 1, `create expected playback after switch ${JSON.stringify(uploadStates)}`);
  assert(uploadLive.every((src) => src.includes('chill-lofi')), `create playing src after crossfade ${JSON.stringify(uploadStates)}`);
  assert((await uploader.getByTestId('upload-bgm').getAttribute('data-bgm-playing')) === 'true', 'create still playing');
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
  assert(
    (await uploader.getByTestId('upload-bgm-track-chill-lofi').getAttribute('aria-checked')) === 'true',
    'create lofi still selected after reload',
  );
  uploadStates = await audioState(uploader, '[data-testid="upload-bgm"] audio');
  assert(uploadStates.every((item) => item.paused), 'create reload does not autoplay');

  console.log('12) create dark and light picker screenshots');
  for (const theme of ['dark', 'light']) {
    await uploader.evaluate((next) => {
      localStorage.setItem('haru-theme', next);
      document.documentElement.setAttribute('data-theme', next);
      document.documentElement.style.colorScheme = next;
    }, theme);
    await uploader.getByTestId('upload-bgm-picker').scrollIntoViewIfNeeded();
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
  assert(
    (await uploader.getByTestId('lookback-bgm-track-chill-lofi').getAttribute('aria-checked')) === 'true',
    'lookback shows create-selected lofi',
  );

  await uploader.close();

  console.log('13) lookback dark and light picker screenshots');
  await recapPlay.click();
  await page.getByTestId('lookback-bgm-picker').waitFor();
  for (const theme of ['dark', 'light']) {
    await page.evaluate((next) => {
      localStorage.setItem('haru-theme', next);
      document.documentElement.setAttribute('data-theme', next);
      document.documentElement.style.colorScheme = next;
    }, theme);
    await page.getByTestId('lookback-bgm-picker').scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(OUT, `${theme}-picker.png`), fullPage: false });
  }

  console.log('LOOKBACK BGM PICKER E2E OK');
} finally {
  await browser.close();
}
