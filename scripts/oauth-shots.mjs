import { chromium, devices } from 'playwright';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';

const BASE = (process.env.BASE_URL || 'http://127.0.0.1:3000').replace(/\/$/, '');
const OUT = process.env.SHOT_DIR;
const iphone = devices['iPhone 13'];

await mkdir(OUT, { recursive: true });
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ ...iphone, locale: 'ko-KR' });
const page = await context.newPage();

await page.goto(`${BASE}/login`, { waitUntil: 'networkidle' });
await page.waitForSelector('[data-testid="oauth-buttons"]', { timeout: 10000 });
await page.waitForTimeout(400);
await page.screenshot({ path: path.join(OUT, 'login-after.png'), fullPage: true });

await page.goto(`${BASE}/register`, { waitUntil: 'networkidle' });
await page.waitForSelector('[data-testid="oauth-buttons"]', { timeout: 10000 });
await page.waitForTimeout(400);
await page.screenshot({ path: path.join(OUT, 'signup-after.png'), fullPage: true });

const google = await page.locator('[data-testid="oauth-google"]').isVisible();
const apple = await page.locator('[data-testid="oauth-apple"]').isVisible();
console.log({ google, apple, out: OUT });
await browser.close();
if (!google || !apple) process.exit(1);
