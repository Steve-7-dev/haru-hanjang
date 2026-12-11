import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

const css = readFileSync(join(root, 'styles/globals.css'), 'utf8');
assert.match(css, /:root,\s*\nhtml\[data-theme='dark'\]/);
assert.match(css, /--bg:\s*#0b0b0d/i);
assert.match(css, /--bg-elevated:\s*#141417/i);
assert.match(css, /--panel:\s*#1c1c21/i);
assert.match(css, /html\[data-theme='light'\]/);
assert.match(css, /\.theme-toggle/);
assert.match(css, /\.upload-numeric-step/);
assert.match(css, /\.upload-dialog-card/);
assert.match(css, /\.upload-dialog-title/);
assert.match(css, /\.upload-dialog-copy/);
assert.match(css, /\.caption-chip\.active/);
assert.doesNotMatch(css, /\.upload-dialog-title\s*\{[^}]*color:\s*#1a1a1a/i);
assert.doesNotMatch(css, /\.upload-dialog-copy\s*\{[^}]*color:\s*#5c5560/i);

const composer = readFileSync(join(root, 'components/web/create/UploadComposer.tsx'), 'utf8');
assert.match(composer, /data-testid="upload-share-confirm-dialog"/);
assert.match(composer, /upload-dialog-title/);
assert.match(composer, /upload-dialog-copy/);

const layout = readFileSync(join(root, 'app/layout.tsx'), 'utf8');
assert.match(layout, /data-theme=\{DEFAULT_THEME\}/);
assert.match(layout, /ThemeProvider/);
assert.match(layout, /THEME_STORAGE_KEY/);

const themeLib = readFileSync(join(root, 'lib/client/theme.ts'), 'utf8');
assert.match(themeLib, /DEFAULT_THEME:\s*AppTheme\s*=\s*'dark'/);

const settings = readFileSync(join(root, 'app/settings/page.tsx'), 'utf8');
assert.match(settings, /data-testid="theme-dark"/);
assert.match(settings, /data-testid="theme-light"/);

const manifest = JSON.parse(readFileSync(join(root, 'web-public/manifest.json'), 'utf8'));
assert.equal(manifest.theme_color, '#0B0B0D');
assert.equal(manifest.background_color, '#0B0B0D');

const constants = readFileSync(join(root, 'constants/theme.ts'), 'utf8');
assert.match(constants, /background:\s*'#0B0B0D'/);

console.log('dark-theme-default: ok');
