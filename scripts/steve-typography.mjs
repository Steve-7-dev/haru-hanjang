/**
 * Steve typography invariants: Grand Hotel wordmark + NanumSquareRound UI + CSP-safe fonts.
 */
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');

const layout = read('app/layout.tsx');
assert.match(layout, /from ['"]@\/lib\/fonts['"]/);
assert.match(layout, /appFontVariables/);
assert.match(layout, /fontSans\.className/);

const fontsLib = read('lib/fonts.ts');
assert.match(fontsLib, /Grand_Hotel/);
assert.match(fontsLib, /next\/font\/google/);
assert.match(fontsLib, /next\/font\/local/);
assert.match(fontsLib, /NanumSquareRound/);
assert.match(fontsLib, /--font-script/);
assert.match(fontsLib, /--font-sans/);
assert.doesNotMatch(fontsLib, /fonts\.googleapis\.com/);

const css = read('styles/globals.css');
assert.match(css, /--font-brand/);
assert.match(css, /NanumSquareRound/);
assert.match(css, /GrandHotel/);
assert.match(css, /\.brand-wordmark/);
assert.match(css, /--tracking-brand/);
assert.doesNotMatch(css, /Pretendard/);

const feed = read('app/(main)/feed/page.tsx');
assert.match(feed, /BrandWordmark/);
assert.match(feed, /components\/web\/BrandWordmark/);

const brand = read('components/web/BrandWordmark.tsx');
assert.match(brand, /brand-wordmark/);
assert.match(brand, /One Day One Shot/);

const constants = read('constants/fonts.ts');
assert.match(constants, /sans:\s*'NanumSquareRound'/);
assert.match(constants, /script:\s*'GrandHotel'/);
assert.doesNotMatch(constants, /Pretendard/);

const nextConfig = read('next.config.ts');
assert.match(nextConfig, /font-src 'self' data:/);
assert.match(nextConfig, /style-src 'self' 'unsafe-inline'/);
assert.doesNotMatch(nextConfig, /fonts\.googleapis\.com/);
assert.doesNotMatch(nextConfig, /fonts\.gstatic\.com/);

const requiredFiles = [
  'assets/fonts/GrandHotel-Regular.ttf',
  'assets/fonts/NanumSquareRoundR.ttf',
  'assets/fonts/NanumSquareRoundB.ttf',
  'assets/fonts/NanumSquareRoundEB.ttf',
  'assets/fonts/web/NanumSquareRoundR.woff2',
  'assets/fonts/web/NanumSquareRoundB.woff2',
  'assets/fonts/web/NanumSquareRoundEB.woff2',
  'web-public/fonts/NanumSquareRoundR.woff2',
  'web-public/fonts/NanumSquareRoundB.woff2',
  'web-public/fonts/NanumSquareRoundEB.woff2',
  'web-public/fonts/GrandHotel-Regular.woff2',
  'licenses/OFL-GrandHotel.txt',
  'licenses/OFL-NanumSquareRound.txt',
];
for (const rel of requiredFiles) {
  assert.ok(existsSync(join(root, rel)), `missing ${rel}`);
}

assert.ok(!existsSync(join(root, 'web-public/fonts/Pretendard-Regular.woff2')), 'Pretendard woff2 removed');
assert.ok(!existsSync(join(root, 'assets/fonts/Pretendard-Regular.otf')), 'Pretendard otf removed');

console.log('steve-typography: ok');
