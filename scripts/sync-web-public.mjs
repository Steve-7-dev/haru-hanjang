import { cpSync, existsSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const root = process.cwd();
const srcDir = join(root, 'web-public');
const destDir = join(root, 'public');

if (!existsSync(srcDir)) {
  console.error('web-public/ missing');
  process.exit(1);
}

mkdirSync(destDir, { recursive: true });

function copyRecursive(src, dest) {
  const st = statSync(src);
  if (st.isDirectory()) {
    mkdirSync(dest, { recursive: true });
    for (const name of readdirSync(src)) {
      copyRecursive(join(src, name), join(dest, name));
    }
    return;
  }
  cpSync(src, dest);
}

for (const name of readdirSync(srcDir)) {
  copyRecursive(join(srcDir, name), join(destDir, name));
}

console.log('Synced web-public/ → public/');
