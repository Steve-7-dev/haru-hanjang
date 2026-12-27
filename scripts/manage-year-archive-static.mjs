/**
 * Static checks for the unconfirmed manage actions and yearly archive.
 */
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

const upload = fs.readFileSync(path.join(root, 'components/web/create/UploadComposer.tsx'), 'utf8');
const archive = fs.readFileSync(path.join(root, 'components/web/ProfileArchive.tsx'), 'utf8');
const yearGrass = fs.readFileSync(path.join(root, 'components/web/YearGrass.tsx'), 'utf8');
const calendarApi = fs.readFileSync(path.join(root, 'app/api/profile/calendar/route.ts'), 'utf8');
const css = fs.readFileSync(path.join(root, 'styles/globals.css'), 'utf8');

assert(!upload.includes('캡션 저장'), 'manage screen no longer has 캡션 저장');
assert(!upload.includes('사진 바꾸기'), 'manage screen no longer has 사진 바꾸기');
assert(upload.includes('사진 변경'), 'photo change overlay label');
assert(upload.includes('upload-caption-edit'), 'inline caption edit button');
assert(upload.includes('수정 하기'), 'inline caption save label');
assert(!upload.includes("'수정'"), 'old 수정 label removed from caption save');
assert(upload.includes('오늘의 사진 확정'), 'confirm action remains');
assert(upload.includes('upload-delete-text'), 'minimal delete control');
assert(upload.includes('TrashIcon'), 'delete uses a trash icon');

assert(archive.includes('연간 기록'), 'yearly tab label');
assert(!archive.includes('올해 잔디'), 'old yearly tab label removed');
assert(yearGrass.includes('d.post?.confirmed'), 'year view filters confirmed posts');
assert(calendarApi.includes('p.confirmed_at IS NOT NULL'), 'calendar API confirmed-only');
assert(!calendarApi.includes('Year grass can still mark own drafts'), 'year API no longer keeps drafts');

assert(css.includes('.upload-photo-change'), 'photo change overlay css');
assert(css.includes('.upload-caption-edit'), 'inline caption edit css');
assert(css.includes('.upload-delete-text'), 'minimal delete css');
assert(/\.upload-delete-text\s*\{[^}]*font-size:\s*15px/s.test(css), 'delete text matches confirm font size');
assert(css.includes("html[data-theme='light'] .upload-delete-text"), 'light-mode delete color');
assert(css.includes('.upload-photo-change,\n.upload-caption-edit'), 'caption save shares photo-change pill styles');
assert(/\.upload-photo-change\s*\{[^}]*right:\s*10px;[^}]*bottom:\s*10px;/s.test(css), 'photo change inset 10px');
assert(/\.upload-caption-edit\s*\{[^}]*right:\s*11px;[^}]*bottom:\s*11px;/s.test(css), 'caption save inset accounts for 1px border');

console.log('manage-year-archive-static PASS');
