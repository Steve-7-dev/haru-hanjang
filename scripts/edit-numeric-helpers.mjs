/**
 * Unit tests for edit numeric + split helpers.
 * Run: node --experimental-strip-types scripts/edit-numeric-helpers.mjs
 */
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';

const tsUrl = pathToFileURL(
  new URL('../lib/client/imageEdit.ts', import.meta.url).pathname,
).href;

const mod = await import(tsUrl);
const {
  clampNumber,
  snapToStep,
  formatEditNumber,
  parseEditNumber,
  clampSplitPercent,
} = mod;

let pass = 0;
let fail = 0;

function check(name, fn) {
  try {
    fn();
    pass += 1;
    console.log(`ok - ${name}`);
  } catch (err) {
    fail += 1;
    console.error(`fail - ${name}: ${err}`);
  }
}

check('clampNumber clamps and rejects NaN', () => {
  assert.equal(clampNumber(1.5, 0.7, 1.3), 1.3);
  assert.equal(clampNumber(0.2, 0.7, 1.3), 0.7);
  assert.equal(clampNumber(1, 0.7, 1.3), 1);
  assert.equal(clampNumber(Number.NaN, 0.7, 1.3), 0.7);
});

check('snapToStep snaps within range', () => {
  assert.equal(snapToStep(1.014, 0.7, 1.3, 0.01), 1.01);
  assert.equal(snapToStep(0.695, 0.7, 1.3, 0.01), 0.7);
  assert.equal(snapToStep(1.306, 0.7, 1.3, 0.01), 1.3);
});

check('formatEditNumber trims zeros', () => {
  assert.equal(formatEditNumber(1, 0.01), '1');
  assert.equal(formatEditNumber(1.2, 0.01), '1.2');
  assert.equal(formatEditNumber(1.25, 0.01), '1.25');
  assert.equal(formatEditNumber(-0.5, 0.01), '-0.5');
});

check('parseEditNumber allows mid-type empties', () => {
  assert.equal(parseEditNumber('', 0.7, 1.3, 0.01), null);
  assert.equal(parseEditNumber('-', -1, 1, 0.01), null);
  assert.equal(parseEditNumber('.', 0, 1, 0.01), null);
  assert.equal(parseEditNumber('1.25', 0.7, 1.3, 0.01), 1.25);
  assert.equal(parseEditNumber('9', 0.7, 1.3, 0.01), 1.3);
  assert.equal(parseEditNumber('-2', -1, 1, 0.01), -1);
});

check('clampSplitPercent stays 0..100', () => {
  assert.equal(clampSplitPercent(-5), 0);
  assert.equal(clampSplitPercent(50), 50);
  assert.equal(clampSplitPercent(140), 100);
});

console.log(JSON.stringify({ ok: fail === 0, pass, fail }, null, 2));
if (fail > 0) process.exitCode = 1;
