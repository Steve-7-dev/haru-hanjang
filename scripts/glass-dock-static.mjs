/**
 * Static checks for floating glass dock + handle helper wiring.
 * Run: node scripts/glass-dock-static.mjs
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const css = readFileSync(join(root, 'styles/globals.css'), 'utf8');
const shell = readFileSync(join(root, 'components/web/IgShell.tsx'), 'utf8');
const nick = readFileSync(join(root, 'lib/client/nickname.ts'), 'utf8');
const feed = readFileSync(join(root, 'app/(main)/feed/page.tsx'), 'utf8');
const profile = readFileSync(join(root, 'app/(main)/profile/page.tsx'), 'utf8');
const comments = readFileSync(join(root, 'app/comments/[id]/page.tsx'), 'utf8');

assert.match(css, /\.nav\s*\{[^}]*border-radius:\s*9999px/s);
assert.match(css, /backdrop-filter:\s*blur\(22px\)\s+saturate\(180%\)/);
assert.match(css, /--nav-float-gap:\s*12px/);
assert.match(css, /\.post-actions\s*\{[^}]*align-items:\s*center/s);
assert.match(css, /\.post-actions button,\s*\n\.post-actions \.post-actions-link/);

assert.match(shell, /aria-label="홈"/);
assert.match(shell, /aria-label="탐색"/);
assert.match(shell, /aria-label="업로드"/);
assert.match(shell, /aria-label="프로필"/);
assert.match(shell, /nav-pill/);
assert.doesNotMatch(shell, />홈</);
assert.doesNotMatch(shell, />탐색</);
assert.doesNotMatch(shell, />프로필</);

assert.match(nick, /export function displayHandle/);
assert.match(nick, /person\.username \|\| person\.nickname \|\| person\.displayName/);

assert.match(feed, /displayHandle/);
assert.match(feed, /feed-author-handle/);
assert.match(feed, /feed-caption-handle/);
assert.match(feed, /post-actions-link/);
assert.doesNotMatch(feed, /displayNickname/);

assert.match(profile, /displayHandle/);
assert.match(profile, /profile-handle/);
assert.doesNotMatch(profile, /displayNickname/);

assert.match(comments, /displayHandle/);
assert.match(comments, /comment-author-handle/);
assert.doesNotMatch(comments, /displayNickname/);

console.log('glass-dock-static: ok');
