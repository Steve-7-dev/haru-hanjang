/**
 * E2E: upload a short muted video, assert feed mute toggle + per-video unmute.
 * Usage: BASE_URL=http://127.0.0.1:3000 node scripts/video-mute-toggle-e2e.mjs
 */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright';

const BASE = (process.env.BASE_URL || 'http://127.0.0.1:3000').replace(/\/$/, '');

function tinyMp4() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'haru-vid-'));
  const out = path.join(dir, 'clip.mp4');
  const r = spawnSync(
    'ffmpeg',
    [
      '-y',
      '-f',
      'lavfi',
      '-i',
      'color=c=black:s=64x64:d=1',
      '-f',
      'lavfi',
      '-i',
      'sine=frequency=440:duration=1',
      '-shortest',
      '-c:v',
      'libx264',
      '-pix_fmt',
      'yuv420p',
      '-c:a',
      'aac',
      '-movflags',
      '+faststart',
      out,
    ],
    { encoding: 'utf8' },
  );
  if (r.status !== 0) {
    throw new Error(`ffmpeg failed: ${r.stderr || r.stdout}`);
  }
  const bytes = fs.readFileSync(out);
  fs.rmSync(dir, { recursive: true, force: true });
  return bytes;
}

async function registerViaApi() {
  const stamp = Date.now();
  const email = `vidmute_${stamp}@example.com`;
  const password = 'password12345';
  const nickname = `vid${String(stamp).slice(-8)}`;
  const res = await fetch(`${BASE}/api/auth/register`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password, passwordConfirm: password, nickname }),
  });
  const json = await res.json().catch(() => ({}));
  assert.ok(res.ok, `register ${res.status} ${JSON.stringify(json)}`);
  const setCookie = res.headers.getSetCookie?.() || [];
  const cookie = setCookie.map((c) => c.split(';')[0]).join('; ');
  assert.ok(cookie.includes('odos_session'), 'session cookie');
  return { email, password, nickname, cookie };
}

const { cookie } = await registerViaApi();
console.log('register ok');

const mp4 = tinyMp4();
const form = new FormData();
form.append('caption', 'muted video e2e');
form.append('image', new Blob([mp4], { type: 'video/mp4' }), 'clip.mp4');
const uploadRes = await fetch(`${BASE}/api/posts/today`, {
  method: 'POST',
  headers: { cookie },
  body: form,
});
const uploadJson = await uploadRes.json().catch(() => ({}));
assert.ok(uploadRes.ok, `upload ${uploadRes.status} ${JSON.stringify(uploadJson)}`);
assert.equal(uploadJson.post?.contentType, 'video/mp4', 'contentType video/mp4');
const postId = uploadJson.post?.id;
assert.ok(postId, 'post id');
console.log('upload ok', postId);

const feedRes = await fetch(`${BASE}/api/feed`, { headers: { cookie } });
const feedJson = await feedRes.json().catch(() => ({}));
assert.ok(feedRes.ok, `feed ${feedRes.status}`);
const feedPost = (feedJson.posts || []).find((p) => p.id === postId);
assert.ok(feedPost, 'feed has post');
assert.equal(feedPost.contentType, 'video/mp4');
console.log('feed api ok');

const sessionValue = cookie
  .split(';')
  .map((p) => p.trim())
  .find((p) => p.startsWith('odos_session='))
  ?.slice('odos_session='.length);
assert.ok(sessionValue, 'session value');

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
});
await context.addCookies([
  {
    name: 'odos_session',
    value: sessionValue,
    url: BASE,
    httpOnly: true,
  },
]);
const page = await context.newPage();

try {
  console.log('feed UI mute toggle');
  await page.goto(`${BASE}/feed`, { waitUntil: 'networkidle' });
  const video = page.locator('[data-testid="post-video"]').first();
  await video.waitFor({ state: 'attached', timeout: 20000 });
  const startsMuted = await video.evaluate((el) => Boolean(el.muted));
  assert.equal(startsMuted, true, 'video starts muted');
  const defaultMuted = await video.evaluate((el) => Boolean(el.defaultMuted));
  assert.equal(defaultMuted, true, 'defaultMuted true');

  const toggle = page.locator('[data-testid="post-video-mute-toggle"]').first();
  await toggle.waitFor({ state: 'visible' });
  const box = await toggle.boundingBox();
  assert.ok(box, 'toggle box');
  assert.ok(box.width >= 32 && box.height >= 32, `touch target ${box.width}x${box.height}`);
  assert.equal(await toggle.getAttribute('aria-label'), '소리 켜기');

  await toggle.click();
  assert.equal(await video.evaluate((el) => el.muted), false, 'unmute works');
  assert.equal(await toggle.getAttribute('aria-label'), '소리 끄기');

  await toggle.click();
  assert.equal(await video.evaluate((el) => el.muted), true, 'remute works');

  console.log('video-mute-toggle-e2e: ok');
} finally {
  await browser.close();
}
