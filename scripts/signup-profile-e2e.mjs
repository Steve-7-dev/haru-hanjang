/**
 * Signup nickname and profile-edit values on profile, feed, and create.
 * Usage: E2E_SEED=1 npm run start
 *        BASE_URL=http://127.0.0.1:3000 node scripts/signup-profile-e2e.mjs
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
  await page.waitForTimeout(200);
}

async function makeJpeg(page, filePath, color, label) {
  const b64 = await page.evaluate(
    async ({ color: fill, label: text }) => {
      const canvas = document.createElement('canvas');
      canvas.width = 320;
      canvas.height = 320;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = fill;
      ctx.fillRect(0, 0, 320, 320);
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 72px sans-serif';
      ctx.fillText(text, 110, 180);
      return canvas.toDataURL('image/jpeg', 0.9).split(',')[1];
    },
    { color, label },
  );
  fs.writeFileSync(filePath, Buffer.from(b64, 'base64'));
}

async function reachCreateCaption(page, jpegPath) {
  await page.goto(`${BASE}/create`, { waitUntil: 'networkidle' });
  await page.getByTestId('upload-pick-stage').waitFor({ timeout: 10000 });
  await page.locator('[data-testid="upload-pick-stage"] input[type="file"]').first().setInputFiles(jpegPath);
  await page.getByTestId('upload-crop-stage').waitFor({ timeout: 10000 });
  await page.getByTestId('upload-next').click();
  await page.getByTestId('upload-edit-stage').waitFor({ timeout: 10000 });
  await page.getByTestId('upload-next').click();
  await page.getByTestId('upload-caption-stage').waitFor({ timeout: 15000 });
  await page.waitForTimeout(320);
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
    extraHTTPHeaders: { 'x-forwarded-for': `203.0.113.${(stamp % 180) + 40}` },
  });
  const page = await context.newPage();
  const nickname = `김${String(stamp).slice(-4)}`;
  const edited = `하늘${String(stamp).slice(-3)}`;
  const bio = '오늘도 한 장';
  const email = `signup_${stamp}@example.com`;
  const password = 'password12345';

  console.log('1) signup collects nickname only');
  await page.goto(`${BASE}/register`, { waitUntil: 'networkidle' });
  await page.getByTestId('register-form').waitFor();
  await page.locator('input[placeholder="이메일"]').fill(email);
  await page.getByTestId('register-next').click();
  await page.getByTestId('register-password').fill(password);
  await page.getByTestId('register-password-confirm').fill(password);
  await page.getByTestId('register-next').click();
  await page.getByTestId('register-nickname').waitFor();
  const signupFields = await page.evaluate(() =>
    [...document.querySelectorAll('[data-testid="register-form"] input')].map((input) => input.getAttribute('placeholder')),
  );
  assert(signupFields.includes('닉네임'), `signup nickname field ${JSON.stringify(signupFields)}`);
  assert(!signupFields.some((field) => /사진|소개|bio|avatar/i.test(field || '')), `signup extra fields ${JSON.stringify(signupFields)}`);
  assert((await page.locator('input[type="file"]').count()) === 0, 'signup has no photo field');
  for (const theme of ['dark', 'light']) {
    await setTheme(page, theme);
    await shot(page, `${theme}-signup-nickname.png`);
  }
  await setTheme(page, 'dark');
  await page.getByTestId('register-nickname').fill(nickname);
  await page.getByTestId('register-next').click();
  await page.waitForURL(/\/feed/, { timeout: 20000 });

  const me = await page.evaluate(async () => (await fetch('/api/auth/me')).json());
  assert(me?.user?.nickname === nickname, `signup nickname ${JSON.stringify(me?.user)}`);
  assert(me?.user?.username === nickname, `signup username ${me?.user?.username}`);
  assert(!me?.user?.avatarUri, `signup avatar ${me?.user?.avatarUri}`);
  assert((me?.user?.bio || '') === '', `signup bio ${me?.user?.bio}`);

  console.log('2) signup nickname shows on feed, profile, and create');
  await page.getByTestId('story-self').waitFor({ timeout: 10000 });
  const feedAfterSignup = await page.evaluate(() => ({
    fallback: document.querySelector('[data-testid="story-self"] .profile-avatar-fallback')?.textContent || '',
    img: Boolean(document.querySelector('[data-testid="story-self"] img')),
  }));
  assert(feedAfterSignup.fallback === '김', `feed initial after signup ${JSON.stringify(feedAfterSignup)}`);
  assert(!feedAfterSignup.img, 'feed has no photo after signup');
  await shot(page, 'dark-feed-after-signup.png');
  await setTheme(page, 'light');
  await shot(page, 'light-feed-after-signup.png');
  await setTheme(page, 'dark');

  await page.getByTestId('tab-profile').click();
  await page.getByTestId('profile-handle').waitFor({ timeout: 10000 });
  assert((await page.getByTestId('profile-handle').innerText()).includes(nickname), 'profile handle after signup');
  assert((await page.getByTestId('profile-username').innerText()).includes(nickname), 'profile title after signup');
  assert((await page.getByTestId('profile-bio').innerText()).includes('소개가 없어요'), 'profile bio empty after signup');
  assert((await page.locator('.profile-avatar-wrap .profile-avatar-fallback').innerText()) === '김', 'profile initial after signup');
  await shot(page, 'dark-profile-after-signup.png');
  await setTheme(page, 'light');
  await shot(page, 'light-profile-after-signup.png');
  await setTheme(page, 'dark');

  const jpegPath = path.join(OUT, 'signup-sample.jpg');
  await makeJpeg(page, jpegPath, '#7fa9d4', '하루');
  await reachCreateCaption(page, jpegPath);
  assert((await page.locator('.upload-caption-username').innerText()) === nickname, 'create name after signup');
  assert((await page.getByTestId('upload-caption-avatar').innerText()).trim() === '김', 'create initial after signup');
  assert((await page.locator('[data-testid="upload-caption-avatar"] img').count()) === 0, 'create has no photo after signup');
  await shot(page, 'dark-create-after-signup.png');
  await setTheme(page, 'light');
  await shot(page, 'light-create-after-signup.png');
  await setTheme(page, 'dark');

  console.log('3) profile edit updates nickname, bio, and photo');
  await page.goto(`${BASE}/profile`, { waitUntil: 'networkidle' });
  await page.getByTestId('profile-edit').click();
  await page.getByTestId('settings-nickname').waitFor({ timeout: 10000 });
  await page.getByTestId('settings-nickname').fill(edited);
  await page.getByTestId('settings-bio').fill(bio);
  const avatarPath = path.join(OUT, 'signup-avatar.jpg');
  await makeJpeg(page, avatarPath, '#c45c26', '하');
  await page.getByTestId('settings-avatar-input').setInputFiles(avatarPath);
  await page.getByTestId('settings-note').waitFor({ timeout: 15000 });
  assert((await page.getByTestId('settings-note').innerText()).includes('사진'), 'avatar saved');
  await page.getByTestId('settings-save-profile').click();
  await page.getByTestId('settings-note').filter({ hasText: '프로필을 저장' }).waitFor({ timeout: 10000 });
  const editedMe = await page.evaluate(async () => (await fetch('/api/auth/me')).json());
  assert(editedMe?.user?.nickname === edited, `edited nickname ${editedMe?.user?.nickname}`);
  assert(editedMe?.user?.bio === bio, `edited bio ${editedMe?.user?.bio}`);
  assert(Boolean(editedMe?.user?.avatarUri), 'edited avatar uri');

  await page.getByTestId('settings-back').click();
  await page.getByTestId('profile-handle').waitFor({ timeout: 10000 });
  assert((await page.getByTestId('profile-handle').innerText()).includes(edited), 'profile handle after edit');
  assert((await page.getByTestId('profile-bio').innerText()).includes(bio), 'profile bio after edit');
  assert((await page.locator('.profile-avatar-wrap img').count()) === 1, 'profile photo after edit');
  await shot(page, 'dark-profile-after-edit.png');
  await setTheme(page, 'light');
  await shot(page, 'light-profile-after-edit.png');
  await setTheme(page, 'dark');

  await page.getByTestId('tab-feed').click();
  await page.getByTestId('story-self').waitFor({ timeout: 10000 });
  assert((await page.locator('[data-testid="story-self"] img').count()) === 1, 'feed photo after edit');
  await shot(page, 'dark-feed-after-edit.png');
  await setTheme(page, 'light');
  await shot(page, 'light-feed-after-edit.png');
  await setTheme(page, 'dark');

  await reachCreateCaption(page, jpegPath);
  assert((await page.locator('.upload-caption-username').innerText()) === edited, 'create name after edit');
  assert((await page.locator('[data-testid="upload-caption-avatar"] img').count()) === 1, 'create photo after edit');
  await shot(page, 'dark-create-after-edit.png');
  await setTheme(page, 'light');
  await shot(page, 'light-create-after-edit.png');

  console.log('SIGNUP PROFILE E2E OK');
} finally {
  await browser.close();
}
