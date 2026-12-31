/**
 * Unconfirmed manage actions + yearly archive confirmed-only.
 * Usage: BASE_URL=http://127.0.0.1:3000 node scripts/manage-year-archive-e2e.mjs
 */
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const BASE = (process.env.BASE_URL || 'http://127.0.0.1:3000').replace(/\/$/, '');
const ART = process.env.SHOT_DIR || '/opt/cursor/artifacts';
fs.mkdirSync(ART, { recursive: true });

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

async function sampleJpeg() {
  const { chromium } = await import('playwright');
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  const b64 = await page.evaluate(async () => {
    const canvas = document.createElement('canvas');
    canvas.width = 800;
    canvas.height = 800;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#cfc8be';
    ctx.fillRect(0, 0, 800, 800);
    ctx.strokeStyle = 'rgba(120, 112, 104, 0.35)';
    ctx.lineWidth = 10;
    for (let i = -800; i < 1600; i += 46) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + 800, 800);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(i, 800);
      ctx.lineTo(i + 800, 0);
      ctx.stroke();
    }
    return canvas.toDataURL('image/jpeg', 0.9).split(',')[1];
  });
  await browser.close();
  return Buffer.from(b64, 'base64');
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
  return { res, json, cookie: nextCookie, text, headers: res.headers };
}

async function register() {
  const stamp = Date.now();
  const email = `mya_${stamp}@example.com`;
  const password = 'password12345';
  const nickname = `mya${String(stamp).slice(-8)}`;
  const { res, json, cookie, headers } = await req('/api/auth/register', {
    method: 'POST',
    body: { email, password, passwordConfirm: password, nickname },
  });
  assert(res.ok, `register ${res.status} ${JSON.stringify(json)}`);
  const secure = /(?:^|;\s*)Secure(?:;|$)/i.test((headers.getSetCookie?.() || []).join('; '));
  return { email, password, nickname, cookie, userId: json.user?.id, secure };
}

async function shot(page, name) {
  const file = path.join(ART, name);
  await page.screenshot({ path: file, fullPage: false });
  return file;
}

const user = await register();
const form = new FormData();
form.append('caption', '일요일. 느린 겨울의 주말.');
form.append('image', new Blob([await sampleJpeg()], { type: 'image/jpeg' }), 'shot.jpg');
const uploaded = await req('/api/posts/today', { method: 'POST', form, cookie: user.cookie });
assert(uploaded.res.ok, `upload ${uploaded.res.status} ${JSON.stringify(uploaded.json)}`);
assert(!uploaded.json.post?.confirmed, 'uploaded post starts unconfirmed');

const todayStatus = await req('/api/posts/today', { cookie: user.cookie });
assert(todayStatus.res.ok, `today status ${todayStatus.res.status}`);
const todayKey = todayStatus.json.dayKey;
assert(todayKey, 'today dayKey');
const year = todayKey.slice(0, 4);
const month = Number(todayKey.slice(5, 7));

const yearDraft = await req(`/api/profile/calendar?year=${year}`, { cookie: user.cookie });
assert(yearDraft.res.ok, `year calendar ${yearDraft.res.status}`);
assert(
  !(yearDraft.json.days || []).some((d) => d.dayKey === todayKey && d.post),
  'year API hides own unconfirmed draft',
);

const monthDraft = await req(`/api/profile/calendar?year=${year}&month=${month}`, {
  cookie: user.cookie,
});
assert(monthDraft.res.ok, `month calendar ${monthDraft.res.status}`);
assert(
  !(monthDraft.json.days || []).some((d) => d.dayKey === todayKey && d.post),
  'month API hides own unconfirmed draft',
);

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

try {
  const sessionToken = user.cookie.replace(/^odos_session=/, '');
  assert(sessionToken, 'session token');
  await context.addCookies([
    {
      name: 'odos_session',
      value: sessionToken,
      url: BASE,
      httpOnly: true,
      secure: Boolean(user.secure) || BASE.startsWith('https://') || process.env.COOKIE_SECURE === '1',
      sameSite: 'Lax',
    },
  ]);

  await page.goto(`${BASE}/create`, { waitUntil: 'networkidle' });
  await page.getByTestId('upload-manage').waitFor({ timeout: 15000 });

  assert(!(await page.getByRole('button', { name: '캡션 저장' }).count()), 'no 캡션 저장 button');
  assert(!(await page.getByRole('button', { name: '사진 바꾸기' }).count()), 'no 사진 바꾸기 button');
  await page.getByTestId('upload-photo-change').waitFor({ state: 'visible' });
  assert((await page.getByTestId('upload-photo-change').innerText()).trim() === '사진 변경', 'photo change label');
  await page.getByRole('button', { name: '오늘의 사진 확정' }).waitFor({ state: 'visible' });
  await page.getByTestId('upload-delete').waitFor({ state: 'visible' });
  assert((await page.getByTestId('upload-delete').innerText()).includes('삭제'), 'delete label');
  assert(!(await page.getByTestId('upload-caption-edit').count()), '수정 하기 hidden until caption is dirty');
  await shot(page, 'manage_unconfirmed_default.png');

  await page.getByLabel('오늘의 한 줄', { exact: true }).fill('일요일. 느린 겨울의 주말. 캡션을 고쳤어요.');
  await page.getByTestId('upload-caption-edit').waitFor({ state: 'visible' });
  assert((await page.getByTestId('upload-caption-edit').innerText()).trim() === '수정 하기', '수정 하기 label');
  await shot(page, 'manage_unconfirmed_caption_edited_v3.png');
  const insets = await page.evaluate(() => {
    const photo = document.querySelector('[data-testid="upload-manage-media"]')?.closest('.upload-manage-media');
    const photoBtn = document.querySelector('[data-testid="upload-photo-change"]');
    const caption = document.querySelector('.upload-caption-box .upload-caption');
    const captionBtn = document.querySelector('[data-testid="upload-caption-edit"]');
    if (!photo || !photoBtn || !caption || !captionBtn) return null;
    const photoBox = photo.getBoundingClientRect();
    const photoBtnBox = photoBtn.getBoundingClientRect();
    const captionBox = caption.getBoundingClientRect();
    const captionBtnBox = captionBtn.getBoundingClientRect();
    const captionBorder = Number.parseFloat(getComputedStyle(caption).borderRightWidth) || 0;
    return {
      photoRight: photoBox.right - photoBtnBox.right,
      photoBottom: photoBox.bottom - photoBtnBox.bottom,
      captionRight: captionBox.right - captionBorder - captionBtnBox.right,
      captionBottom: captionBox.bottom - captionBorder - captionBtnBox.bottom,
    };
  });
  assert(insets, 'pill inset measurements');
  assert(Math.abs(insets.photoRight - 10) <= 1, `photo right inset ${insets.photoRight}`);
  assert(Math.abs(insets.photoBottom - 10) <= 1, `photo bottom inset ${insets.photoBottom}`);
  assert(Math.abs(insets.captionRight - insets.photoRight) <= 1, `caption right gap ${insets.captionRight} vs photo ${insets.photoRight}`);
  assert(Math.abs(insets.captionBottom - insets.photoBottom) <= 1, `caption bottom gap ${insets.captionBottom} vs photo ${insets.photoBottom}`);

  await page.getByTestId('upload-photo-change').click();
  await page.getByTestId('upload-pick-stage').waitFor({ timeout: 10000 });
  await page.goto(`${BASE}/create`, { waitUntil: 'networkidle' });
  await page.getByTestId('upload-manage').waitFor({ timeout: 15000 });
  await page.getByLabel('오늘의 한 줄', { exact: true }).fill('일요일. 느린 겨울의 주말. 캡션을 고쳤어요.');
  await page.getByTestId('upload-caption-edit').waitFor({ state: 'visible' });

  await page.getByTestId('upload-caption-edit').click();
  await page.getByTestId('upload-caption-edit').waitFor({ state: 'hidden', timeout: 10000 });
  const saved = await req('/api/posts/today', { cookie: user.cookie });
  assert(saved.json.post?.caption === '일요일. 느린 겨울의 주말. 캡션을 고쳤어요.', 'caption saved');

  await page.evaluate(() => {
    window.localStorage.setItem('haru-theme', 'light');
    document.documentElement.setAttribute('data-theme', 'light');
    document.documentElement.style.colorScheme = 'light';
  });
  await page.reload({ waitUntil: 'networkidle' });
  await page.getByTestId('upload-manage').waitFor({ timeout: 15000 });
  await shot(page, 'manage_unconfirmed_light.png');
  await page.getByLabel('오늘의 한 줄', { exact: true }).fill('라이트 모드에서 캡션을 고쳤어요.');
  await page.getByTestId('upload-caption-edit').waitFor({ state: 'visible' });
  await shot(page, 'manage_unconfirmed_light_caption_edited_v2.png');
  await page.getByLabel('오늘의 한 줄', { exact: true }).fill('일요일. 느린 겨울의 주말. 캡션을 고쳤어요.');

  await page.evaluate(() => {
    window.localStorage.setItem('haru-theme', 'dark');
    document.documentElement.setAttribute('data-theme', 'dark');
    document.documentElement.style.colorScheme = 'dark';
  });

  await page.goto(`${BASE}/profile`, { waitUntil: 'networkidle' });
  await page.getByTestId('archive-view-year').waitFor({ timeout: 10000 });
  assert((await page.getByTestId('archive-view-year').innerText()).trim() === '연간 기록', 'yearly tab label');
  assert(!(await page.locator('text=올해 잔디').count()), 'old yearly label gone');
  await page.getByTestId('archive-view-year').click();
  await page.getByTestId('profile-year-grass').waitFor({ timeout: 10000 });
  assert(!(await page.getByTestId('year-grass-shot').count()), 'year view hides unconfirmed draft');
  await page.evaluate(() => window.scrollTo(0, 0));
  await shot(page, 'year_archive_unconfirmed_hidden.png');

  const confirm = await req('/api/posts/today/confirm', {
    method: 'POST',
    body: {},
    cookie: user.cookie,
  });
  assert(confirm.res.ok, `confirm ${confirm.res.status} ${JSON.stringify(confirm.json)}`);

  const yearConfirmed = await req(`/api/profile/calendar?year=${year}`, { cookie: user.cookie });
  assert(
    (yearConfirmed.json.days || []).some((d) => d.dayKey === todayKey && d.post?.confirmed),
    'year API shows confirmed photo',
  );

  await page.reload({ waitUntil: 'networkidle' });
  await page.getByTestId('archive-view-year').click();
  await page.getByTestId('profile-year-grass').waitFor({ timeout: 10000 });
  assert((await page.getByTestId('year-grass-shot').count()) >= 1, 'year view shows confirmed photo');
  await page.getByTestId('year-grass-shot').first().evaluate((el) => {
    el.scrollIntoView({ block: 'center', inline: 'nearest' });
  });
  await shot(page, 'year_archive_confirmed_visible.png');

  await page.goto(`${BASE}/create`, { waitUntil: 'networkidle' });
  await page.getByTestId('upload-manage').waitFor({ timeout: 15000 });
  assert(!(await page.getByTestId('upload-photo-change').count()), 'photo change hidden after confirm');
  await page.getByTestId('upload-delete').waitFor({ state: 'visible' });
  await shot(page, 'manage_confirmed_delete.png');

  console.log(JSON.stringify({ ok: true, art: ART }, null, 2));
} catch (err) {
  await shot(page, 'manage_year_archive_error.png').catch(() => null);
  console.error(JSON.stringify({ ok: false, error: String(err) }, null, 2));
  process.exitCode = 1;
} finally {
  await browser.close();
}
