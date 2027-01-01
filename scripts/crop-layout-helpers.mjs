/**
 * Unit tests for crop shrink / rotate layout helpers.
 * Run: node --experimental-strip-types scripts/crop-layout-helpers.mjs
 */
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';

const tsUrl = pathToFileURL(new URL('../lib/client/imageEdit.ts', import.meta.url).pathname).href;
const mod = await import(tsUrl);
const {
  FEED_CROP_RATIO,
  aspectRatioValue,
  minCropScale,
  clampCrop,
  cropLayout,
  normalizeRotate,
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

check('feed crop ratio is square', () => {
  assert.equal(FEED_CROP_RATIO, 1);
  assert.equal(aspectRatioValue('4:5', 800, 1000), 1);
  assert.equal(aspectRatioValue('original', 1600, 900), 1);
});

check('portrait photo can shrink until the full frame fits', () => {
  const min = minCropScale(800, 1000, 360, 360, 0);
  assert.ok(min < 1, `min scale ${min}`);
  assert.ok(Math.abs(min - 0.8) < 0.001, `expected ~0.8, got ${min}`);
});

check('square photo cannot shrink below cover', () => {
  assert.equal(minCropScale(900, 900, 360, 360, 0), 1);
});

check('clampCrop allows contain scale and keeps photo in frame', () => {
  const next = clampCrop(800, 1000, 360, 360, {
    scale: 0.2,
    offsetX: 80,
    offsetY: -90,
    rotate: 0,
  });
  assert.ok(Math.abs(next.scale - 0.8) < 0.001, `clamped scale ${next.scale}`);
  const layout = cropLayout(800, 1000, 360, 360, next);
  assert.ok(layout.aabbW <= 360.01, `aabbW ${layout.aabbW}`);
  assert.ok(layout.aabbH <= 360.01, `aabbH ${layout.aabbH}`);
  assert.equal(next.viewW, 360);
  assert.equal(next.viewH, 360);
});

check('normalizeRotate wraps past 180', () => {
  assert.equal(normalizeRotate(270), -90);
  assert.equal(normalizeRotate(-270), 90);
  assert.equal(normalizeRotate(90), 90);
});

check('90 degree rotate updates min scale for a portrait photo', () => {
  const upright = minCropScale(800, 1000, 360, 360, 0);
  const turned = minCropScale(800, 1000, 360, 360, 90);
  assert.ok(Math.abs(upright - turned) < 0.001, `${upright} vs ${turned}`);
});

console.log(JSON.stringify({ ok: fail === 0, pass, fail }, null, 2));
if (fail > 0) process.exitCode = 1;
