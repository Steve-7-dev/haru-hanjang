/**
 * Liquid Glass layer stays reusable, photo-safe, and readable in both themes.
 * Run: node scripts/liquid-glass-static.mjs
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const css = readFileSync(join(root, 'styles/globals.css'), 'utf8');

assert.match(css, /--lg-blur:\s*28px/);
assert.match(css, /--lg-sheen:/);
assert.match(css, /--lg-shadow:/);
assert.match(css, /-webkit-backdrop-filter:\s*blur\(22px\)\s+saturate\(180%\)/);
assert.match(css, /backdrop-filter:\s*blur\(22px\)\s+saturate\(180%\)/);
assert.match(css, /@media \(prefers-reduced-transparency:\s*reduce\)/);
assert.match(css, /@media \(prefers-reduced-motion:\s*reduce\)/);
assert.match(css, /:where\(\.lg,/);
assert.match(css, /\.tagline\.lg-toast/);
assert.match(css, /rgba\(0,\s*0,\s*0,\s*0\.55\)/);
assert.match(css, /\.memories-card\s*\{[^}]*min-height:\s*36px/s);
assert.match(css, /\.memories-card\s*\{[^}]*padding:\s*8px 12px/s);
assert.match(css, /\.post-img\s*\{[^}]*object-fit:\s*cover/s);
assert.doesNotMatch(css, /\.post-img\s*\{[^}]*backdrop-filter/s);
assert.doesNotMatch(css, /\.post-video\s*\{[^}]*backdrop-filter/s);

const shell = readFileSync(join(root, 'components/web/IgShell.tsx'), 'utf8');
assert.match(shell, /className="nav lg lg-dock"/);

console.log('liquid-glass-static: ok');
