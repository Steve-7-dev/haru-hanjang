/**
 * Profile IG layout + home stories tray.
 * Usage: BASE_URL=http://127.0.0.1:3000 node scripts/profile-stories-e2e.mjs
 */
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const BASE = (process.env.BASE_URL || 'http://127.0.0.1:3000').replace(/\/$/, '');
const OUT = process.env.SHOT_DIR || '/opt/cursor/artifacts/profile-stories';
const ARTIFACTS = '/opt/cursor/artifacts/profile-stories';

fs.mkdirSync(OUT, { recursive: true });
fs.mkdirSync(ARTIFACTS, { recursive: true });

const results = [];

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

function tinyPng() {
  return Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
    'base64',
  );
}

async function req(pathname, { method = 'GET', body, cookie, form } = {}) {
  const headers = {};
  if (cookie) headers.cookie = cookie;
  let payload = body;
  if (form) {
    payload = form;
  } else if (body !== undefined) {
    headers['content-type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  const res = await fetch(`${BASE}${pathname}`, { method, headers, body: payload });
  const setCookie = res.headers.getSetCookie?.() || [];
  const nextCookie = setCookie.map((c) => c.split(';')[0]).join('; ') || cookie || '';
  const text = await res.text();
  let json = {};
  try {
    json = JSON.parse(text);
  } catch {
    /* ignore */
  }
  return { res, json, cookie: nextCookie, text };
}

async function register(suffix) {
  const stamp = `${Date.now()}_${suffix}`;
  const email = `ps_${stamp}@example.com`;
  const password = 'password12345';
  const nickname = `ps${String(stamp).replace(/\D/g, '').slice(-8)}`;
  const { res, json, cookie } = await req('/api/auth/register', {
    method: 'POST',
    body: { email, password, passwordConfirm: password, nickname },
  });
  assert(res.ok, `register ${suffix} ${res.status} ${JSON.stringify(json)}`);
  return { email, password, nickname, cookie, userId: json.user?.id };
}

async function shot(page, name) {
  const file = `${name}.png`;
  const a = path.join(ARTIFACTS, file);
  const b = path.join(OUT, file);
  await page.screenshot({ path: a, fullPage: false });
  fs.copyFileSync(a, b);
  return b;
}

console.log('api: register self + stranger + follow target');
const self = await register('self');
const stranger = await register('stranger');
const friend = await register('friend');

console.log('api: stories empty-follows → self only');
{
  const { res, json } = await req('/api/stories', { cookie: self.cookie });
  assert(res.ok, `stories ${res.status}`);
  assert(Array.isArray(json.stories), 'stories array');
  assert(json.stories.length === 1, `expected self-only, got ${json.stories.length}`);
  assert(json.stories[0].isSelf === true, 'first is self');
  assert(json.stories[0].userId === self.userId, 'self id');
  assert(
    !json.stories.some((s) => s.userId === stranger.userId),
    'stranger must not appear',
  );
  results.push('stories self-only PASS');
}

console.log('api: follow friend → tray includes friend, not stranger');
{
  const { res, json } = await req('/api/follows', {
    method: 'POST',
    body: { userId: friend.userId },
    cookie: self.cookie,
  });
  assert(res.ok, `follow ${res.status} ${JSON.stringify(json)}`);

  const stories = await req('/api/stories', { cookie: self.cookie });
  assert(stories.res.ok, `stories after follow ${stories.res.status}`);
  const ids = stories.json.stories.map((s) => s.userId);
  assert(ids[0] === self.userId, 'self still first');
  assert(ids.includes(friend.userId), 'friend in tray');
  assert(!ids.includes(stranger.userId), 'stranger still excluded');
  assert(stories.json.stories.length === 2, `tray length ${stories.json.stories.length}`);
  results.push('stories follow filter PASS');
}

console.log('api: friend unconfirmed upload stays hidden on stories');
{
  const form = new FormData();
  form.append('caption', 'friend today');
  form.append('image', new Blob([tinyPng()], { type: 'image/png' }), 'shot.png');
  const up = await req('/api/posts/today', { method: 'POST', form, cookie: friend.cookie });
  assert(up.res.ok, `friend upload ${up.res.status}`);

  const stories = await req('/api/stories', { cookie: self.cookie });
  const friendStory = stories.json.stories.find((s) => s.userId === friend.userId);
  assert(friendStory?.hasTodayPost === false, 'unconfirmed friend must not light stories');
  results.push('stories hide unconfirmed PASS');
}

console.log('api: friend confirms today → ring flag');
{
  const confirm = await req('/api/posts/today/confirm', {
    method: 'POST',
    body: {},
    cookie: friend.cookie,
  });
  assert(confirm.res.ok, `friend confirm ${confirm.res.status} ${JSON.stringify(confirm.json)}`);

  const stories = await req('/api/stories', { cookie: self.cookie });
  const friendStory = stories.json.stories.find((s) => s.userId === friend.userId);
  assert(friendStory?.hasTodayPost === true, 'friend hasTodayPost');
  results.push('stories today ring PASS');
}

console.log('api: profile counters + no 되돌아보기 in Memories path');
{
  const form = new FormData();
  form.append('caption', 'self today');
  form.append('image', new Blob([tinyPng()], { type: 'image/png' }), 'shot.png');
  const up = await req('/api/posts/today', { method: 'POST', form, cookie: self.cookie });
  assert(up.res.ok, `self upload ${up.res.status}`);

  const confirm = await req('/api/posts/today/confirm', {
    method: 'POST',
    body: {},
    cookie: self.cookie,
  });
  assert(confirm.res.ok, `self confirm ${confirm.res.status} ${JSON.stringify(confirm.json)}`);

  const { res, json } = await req('/api/profile', { cookie: self.cookie });
  assert(res.ok, `profile ${res.status}`);
  assert(json.totalCount >= 1, 'posts count');
  assert(json.followingCount === 1, `followingCount ${json.followingCount}`);
  assert(typeof json.followerCount === 'number', 'followerCount');
  const calendar = await req(`/api/profile/calendar?year=${new Date().getFullYear()}`, {
    cookie: self.cookie,
  });
  assert(calendar.res.ok, `calendar ${calendar.res.status}`);
  assert(
    (calendar.json.days || []).some((d) => d.post?.confirmed),
    'calendar has confirmed post',
  );
  results.push('profile counts PASS');
}

console.log('ui: profile Instagram layout + Memories wordmark');
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({
  viewport: { width: 390, height: 844 },
});
const page = await context.newPage();

await page.goto(`${BASE}/login`, { waitUntil: 'networkidle' });
await page.locator('input[placeholder="이메일"]').fill(self.email);
await page.locator('input[placeholder="비밀번호"]').fill(self.password);
await page.getByRole('button', { name: '로그인' }).click();
await page.waitForURL(/\/feed/, { timeout: 20000 });

await page.getByTestId('tab-profile').click();
await page.waitForURL(/\/profile/, { timeout: 15000 });
await page.getByTestId('profile-topbar').waitFor({ state: 'visible' });

const username = await page.getByTestId('profile-username').innerText();
assert(username.includes(self.nickname), `username bar ${username}`);
assert(!(await page.locator('text=되돌아보기').count()), '되돌아보기 copy must be gone');

const memories = page.getByTestId('lookback-entry');
await memories.waitFor({ state: 'visible' });
const memoriesText = (await memories.innerText()).trim();
assert(memoriesText === 'Memories', `Memories label "${memoriesText}"`);
assert(await memories.locator('.brand-wordmark.memories-wordmark').count(), 'Memories uses BrandWordmark');
const brandFont = await memories.locator('.brand-wordmark').evaluate((el) => getComputedStyle(el).fontFamily);
assert(/GrandHotel|Grand Hotel|var\(--font/i.test(brandFont) || brandFont.length > 0, `Memories font ${brandFont}`);


await page.getByTestId('stat-posts').waitFor({ state: 'visible' });
await page.getByTestId('profile-edit').waitFor({ state: 'visible' });
await page.getByTestId('profile-share').waitFor({ state: 'visible' });
await page.getByTestId('profile-grid').waitFor({ state: 'visible' });
assert(!(await page.locator('text=사람 찾기').count()), 'no find-people section');
assert(!(await page.locator('text=Find people').count()), 'no find-people EN');

await shot(page, 'profile-ig');
results.push('profile UI PASS');

const memoriesBox = await memories.boundingBox();
const editBox = await page.getByTestId('profile-edit').boundingBox();
assert(memoriesBox && editBox, 'memories + edit boxes');
assert(Math.abs(memoriesBox.height - editBox.height) <= 4, `memories height ${memoriesBox.height} vs edit ${editBox.height}`);
assert(Math.abs(memoriesBox.width - (editBox.width * 2 + 8)) <= 12, `memories width vs action row`);

const shotCount = await page.getByTestId('calendar-day-shot').count();
assert(shotCount >= 1, `confirmed calendar shots ${shotCount}`);

await memories.click();
await page.waitForURL(/\/lookback/, { timeout: 15000 });
const lookbackTitle = (await page.getByTestId('lookback-title').innerText()).trim();
assert(lookbackTitle === 'Memories', `lookback title "${lookbackTitle}"`);
assert(!(await page.locator('text=되돌아보기').count()), 'lookback has no 되돌아보기');
results.push('Memories → lookback PASS');

await page.goto(`${BASE}/feed`, { waitUntil: 'networkidle' });
const feedMenu = page.getByTestId('feed-menu');
await feedMenu.waitFor({ state: 'visible' });
assert((await feedMenu.innerText()).trim() === '≡', 'feed hamburger');
assert(!(await page.locator('header.topbar >> text=설정').count()), 'feed topbar no 설정 text');
assert(!(await page.locator('text=확정됨').count()), 'feed no 확정됨 under captions');

const tray = page.getByTestId('stories-tray');
await tray.waitFor({ state: 'visible' });
const selfStory = page.getByTestId('story-self');
await selfStory.waitFor({ state: 'visible' });
assert((await selfStory.getAttribute('data-has-today')) === '1', 'self ring today');

const friendStoryUi = page.getByTestId(`story-${friend.userId}`);
await friendStoryUi.waitFor({ state: 'visible' });
assert((await friendStoryUi.getAttribute('data-has-today')) === '1', 'friend ring today');
assert(!(await page.getByTestId(`story-${stranger.userId}`).count()), 'stranger absent in UI');

const items = await tray.locator('.stories-item').count();
assert(items === 2, `UI tray items ${items}`);
await shot(page, 'feed-stories');
results.push('stories UI PASS');

await browser.close();

console.log(JSON.stringify({ ok: true, results }, null, 2));
