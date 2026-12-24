/**
 * Static checks for Instagram profile + stories tray markup/CSS.
 */
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const files = {
  profile: path.join(root, 'app/(main)/profile/page.tsx'),
  feed: path.join(root, 'app/(main)/feed/page.tsx'),
  css: path.join(root, 'styles/globals.css'),
  storiesApi: path.join(root, 'app/api/stories/route.ts'),
  followsMigration: path.join(root, 'migrations/009_follows.sql'),
};

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

const profile = fs.readFileSync(files.profile, 'utf8');
const feed = fs.readFileSync(files.feed, 'utf8');
const css = fs.readFileSync(files.css, 'utf8');
const storiesApi = fs.readFileSync(files.storiesApi, 'utf8');
const migration = fs.readFileSync(files.followsMigration, 'utf8');

assert(!profile.includes('되돌아보기'), 'profile must not contain 되돌아보기');
assert(profile.includes('Memories'), 'profile Memories label');
assert(profile.includes('BrandWordmark'), 'Memories uses BrandWordmark');
assert(profile.includes('memories-wordmark'), 'Memories sizing class');
assert(profile.includes('프로필 편집'), 'edit button');
assert(profile.includes('프로필 공유'), 'share button');
assert(profile.includes('연속'), 'streak counter');
assert(profile.includes('올해'), 'year counter');
assert(profile.includes('팔로워'), 'followers remain visible');
assert(profile.includes('팔로잉'), 'following remain visible');
assert(profile.includes('ProfileArchive'), 'calendar archive');
assert(!/사람\s*찾기|Find people|Suggested/i.test(profile), 'no find-people section');

assert(feed.includes('StoriesTray'), 'feed mounts StoriesTray');
assert(feed.includes('/api/stories'), 'feed loads stories API');
assert(feed.includes('BrandWordmark'), 'feed uses BrandWordmark');

assert(css.includes('.memories-card'), 'memories card css');
assert(/\.memories-card\s*\{[^}]*min-height:\s*36px/s.test(css), 'memories card matches action height');
assert(css.includes('.stories-tray'), 'stories tray css');
assert(css.includes('.brand-wordmark'), 'brand-wordmark css');
assert(css.includes('--font-brand'), 'font-brand variable');

const lookback = fs.readFileSync(path.join(root, 'app/(main)/lookback/page.tsx'), 'utf8');
assert(lookback.includes('Memories'), 'lookback title Memories');
assert(!lookback.includes('되돌아보기'), 'lookback has no 되돌아보기 title');
assert(!feed.includes('확정됨'), 'feed has no 확정됨 under captions');
assert(feed.includes('≡'), 'feed hamburger menu');

const fontsTs = fs.readFileSync(path.join(root, 'lib/fonts.ts'), 'utf8');
const constantsFonts = fs.readFileSync(path.join(root, 'constants/fonts.ts'), 'utf8');
assert(fontsTs.includes('fontScript'), 'lib/fonts fontScript');
assert(constantsFonts.includes('script:'), 'FontFamily.script');
assert(constantsFonts.includes('GrandHotel'), 'GrandHotel script family');

assert(storiesApi.includes('follows'), 'stories joins follows');
assert(storiesApi.includes('isSelf'), 'stories marks self');
assert(storiesApi.includes('confirmed_at IS NOT NULL'), 'stories count confirmed posts only');
assert(migration.includes('CREATE TABLE IF NOT EXISTS follows'), 'follows migration');

console.log('profile-stories-static PASS');
