/**
 * Unit/source checks for muted-by-default video + unmute toggle.
 * Run: node scripts/video-mute-toggle.mjs
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');

const mutedVideo = readFileSync(join(root, 'components/web/MutedVideo.tsx'), 'utf8');
assert.match(mutedVideo, /\smuted\b/);
assert.match(mutedVideo, /el\.defaultMuted = true/);
assert.match(mutedVideo, /video-mute-toggle/);
assert.match(mutedVideo, /stopPropagation/);
assert.match(mutedVideo, /aria-label=\{muted \? '소리 켜기' : '소리 끄기'\}/);
assert.match(mutedVideo, /useState\(true\)/);
assert.match(mutedVideo, /data-testid=\{`\$\{testId\}-mute-toggle`\}/);

const postMedia = readFileSync(join(root, 'components/web/PostMedia.tsx'), 'utf8');
assert.match(postMedia, /MutedVideo/);
assert.match(postMedia, /isVideoContentType/);

const css = readFileSync(join(root, 'styles/globals.css'), 'utf8');
assert.match(css, /\.video-mute-toggle\s*\{/);
assert.match(css, /right:\s*12px/);
assert.match(css, /bottom:\s*12px/);
assert.match(css, /border-radius:\s*999px/);
assert.match(css, /rgba\(0,\s*0,\s*0,\s*0\.55\)/);

const feed = readFileSync(join(root, 'app/(main)/feed/page.tsx'), 'utf8');
assert.match(feed, /PostMedia/);
assert.doesNotMatch(feed, /<img className="post-img"/);

const explore = readFileSync(join(root, 'app/(main)/explore/page.tsx'), 'utf8');
assert.match(explore, /PostMedia/);

const profile = readFileSync(join(root, 'app/(main)/profile/page.tsx'), 'utf8');
assert.match(profile, /PostMedia/);

const composer = readFileSync(join(root, 'components/web/create/UploadComposer.tsx'), 'utf8');
assert.match(composer, /PostMedia/);
assert.match(composer, /video\/mp4/);
assert.match(composer, /isVideoFile/);

const feedApi = readFileSync(join(root, 'app/api/feed/route.ts'), 'utf8');
const feedPosts = readFileSync(join(root, 'lib/server/feedPosts.ts'), 'utf8');
assert.match(feedPosts, /contentType: r\.content_type/);
assert.match(feedApi, /JOIN media m ON m\.id = p\.media_id/);

const todayApi = readFileSync(join(root, 'app/api/posts/today/route.ts'), 'utf8');
assert.match(todayApi, /detectMediaMime/);
assert.match(todayApi, /ALLOWED_MEDIA_TYPES/);

// Magic-byte detection (compiled via strip-types not needed — use dynamic import of ts via require path won't work).
// Re-implement expected sniff contracts against the source module by spawning node --experimental-strip-types.
const { spawnSync } = await import('node:child_process');
const sniff = spawnSync(
  process.execPath,
  [
    '--experimental-strip-types',
    '-e',
    `
import assert from 'node:assert/strict';
import { detectMediaMime, detectVideoMime, ALLOWED_VIDEO_TYPES } from './lib/server/imageBytes.ts';

assert.equal(ALLOWED_VIDEO_TYPES.has('video/mp4'), true);
assert.equal(ALLOWED_VIDEO_TYPES.has('video/webm'), true);

const mp4 = Buffer.alloc(32, 0);
mp4.write('ftyp', 4, 'ascii');
mp4.write('isom', 8, 'ascii');
assert.equal(detectVideoMime(mp4), 'video/mp4');
assert.equal(detectMediaMime(mp4), 'video/mp4');

const webm = Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00]);
assert.equal(detectVideoMime(webm), 'video/webm');
assert.equal(detectMediaMime(webm), 'video/webm');

const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
assert.equal(detectMediaMime(png), 'image/png');
console.log('mime-sniff: ok');
`,
  ],
  { cwd: root, encoding: 'utf8' },
);
assert.equal(sniff.status, 0, sniff.stderr || sniff.stdout);
assert.match(sniff.stdout, /mime-sniff: ok/);

const kind = spawnSync(
  process.execPath,
  [
    '--experimental-strip-types',
    '-e',
    `
import assert from 'node:assert/strict';
import { isVideoContentType } from './lib/client/mediaKind.ts';
assert.equal(isVideoContentType('video/mp4'), true);
assert.equal(isVideoContentType('VIDEO/WEBM'), true);
assert.equal(isVideoContentType('image/png'), false);
assert.equal(isVideoContentType(null), false);
console.log('mediaKind: ok');
`,
  ],
  { cwd: root, encoding: 'utf8' },
);
assert.equal(kind.status, 0, kind.stderr || kind.stdout);

console.log('video-mute-toggle: ok');
