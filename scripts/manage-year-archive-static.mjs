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
assert(css.includes("html[data-theme='light'] .upload-delete-text"), 'light-mode delete color');

console.log('manage-year-archive-static PASS');
