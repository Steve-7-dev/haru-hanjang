/**
 * Unit tests for displayHandle / displayNickname priority.
 * Run: node --experimental-strip-types scripts/display-handle.mjs
 */
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';

const tsUrl = pathToFileURL(
  new URL('../lib/client/nickname.ts', import.meta.url).pathname,
).href;

const mod = await import(tsUrl);
const { displayHandle, displayNickname } = mod;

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

check('displayHandle prefers username over displayName', () => {
  assert.equal(
    displayHandle({ username: 'id', displayName: '김진우', nickname: '김진우' }),
    'id',
  );
});

check('displayHandle falls back to nickname then displayName', () => {
  assert.equal(displayHandle({ nickname: 'nick', displayName: 'Name' }), 'nick');
  assert.equal(displayHandle({ displayName: 'Name' }), 'Name');
  assert.equal(displayHandle(null), '');
});

check('displayNickname still prefers nickname/displayName for settings', () => {
  assert.equal(
    displayNickname({ username: 'id', displayName: '김진우', nickname: '김진우' }),
    '김진우',
  );
});

console.log(JSON.stringify({ pass, fail }));
if (fail) process.exit(1);
