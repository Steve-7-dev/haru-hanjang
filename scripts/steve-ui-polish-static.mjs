/**
 * Static checks for Steve UI polish: Memories sizing, hamburger, no 확정됨,
 * lookback title, profile lock badge.
 */
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

const profile = fs.readFileSync(path.join(root, 'app/(main)/profile/page.tsx'), 'utf8');
const feed = fs.readFileSync(path.join(root, 'app/(main)/feed/page.tsx'), 'utf8');
const lookback = fs.readFileSync(path.join(root, 'app/(main)/lookback/page.tsx'), 'utf8');
const css = fs.readFileSync(path.join(root, 'styles/globals.css'), 'utf8');
const upload = fs.readFileSync(path.join(root, 'components/web/create/UploadComposer.tsx'), 'utf8');

assert(profile.includes('Memories'), 'profile Memories');
assert(profile.includes('ProfileArchive'), 'profile calendar archive');
const calendar = fs.readFileSync(path.join(root, 'components/web/DayCalendar.tsx'), 'utf8');
assert(calendar.includes('calendar-day-thumb'), 'calendar day thumbnail');
assert(calendar.includes('day-calendar-scrim'), 'calendar date scrim');
assert(!calendar.includes('🔒'), 'calendar does not cover photos with a lock emoji');
assert(!profile.includes('확정됨'), 'profile has no 확정됨');

assert(feed.includes('≡'), 'feed hamburger');
assert(feed.includes('feed-menu'), 'feed menu test id');
assert(!/href="\/settings"[^>]*>\s*설정\s*</.test(feed), 'feed must not show 설정 text');
assert(!feed.includes('확정됨'), 'feed has no 확정됨');

assert(lookback.includes('Memories'), 'lookback title Memories');
assert(lookback.includes('BrandWordmark'), 'lookback uses BrandWordmark');
assert(!lookback.includes('되돌아보기'), 'lookback page title not 되돌아보기');

assert(css.includes('.memories-card'), 'memories card');
assert(/\.memories-card\s*\{[^}]*min-height:\s*36px/s.test(css), 'memories matches action row height');
assert(/\.memories-card\s*\{[^}]*padding:\s*8px 12px/s.test(css), 'memories matches action padding');
assert(/\.memories-wordmark\s*\{[^}]*font-size:\s*20px/s.test(css), 'Memories script shrunk');
assert(css.includes('.day-calendar-media'), 'calendar thumbnail css');
assert(css.includes('object-fit: cover'), 'calendar photos cover the cell');

assert(!upload.includes('확정됨'), 'upload has no 확정됨 badge/status copy');
assert(!upload.includes('수정·재업로드 불가'), 'no verbose confirmed help under manage');
assert(!upload.includes('확정 전에는 수정할 수 있습니다'), 'no verbose draft help under manage');

console.log('steve-ui-polish-static PASS');
