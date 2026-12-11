/**
 * Unit tests for caption suggestion chip append behavior.
 * Run: node --experimental-strip-types scripts/caption-append.mjs
 */
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';

const tsUrl = pathToFileURL(
  new URL('../lib/captionSuggest.ts', import.meta.url).pathname,
).href;

const { appendCaptionSuggestion } = await import(tsUrl);

const MAX = 2200;

// Empty → insert with no leading space
assert.equal(appendCaptionSuggestion('', '오늘 한 장', MAX), '오늘 한 장');
assert.equal(appendCaptionSuggestion('   ', '오늘 한 장', MAX), '오늘 한 장');
assert.equal(appendCaptionSuggestion('\n\t', '오늘 한 장', MAX), '오늘 한 장');

// Existing non-whitespace → append with one space
assert.equal(
  appendCaptionSuggestion('이미 쓴 말', '추천 문구', MAX),
  '이미 쓴 말 추천 문구',
);

// Trailing spaces → keep a single space separator (no double space)
assert.equal(
  appendCaptionSuggestion('이미 쓴 말 ', '추천 문구', MAX),
  '이미 쓴 말 추천 문구',
);
assert.equal(
  appendCaptionSuggestion('이미 쓴 말   ', '추천 문구', MAX),
  '이미 쓴 말 추천 문구',
);
assert.equal(
  appendCaptionSuggestion('이미 쓴 말\t', '추천 문구', MAX),
  '이미 쓴 말 추천 문구',
);

// Trailing newline → append naturally (no extra space)
assert.equal(
  appendCaptionSuggestion('이미 쓴 말\n', '추천 문구', MAX),
  '이미 쓴 말\n추천 문구',
);
assert.equal(
  appendCaptionSuggestion('이미 쓴 말\r\n', '추천 문구', MAX),
  '이미 쓴 말\r\n추천 문구',
);

// Repeated clicks → keep appending
let caption = '';
caption = appendCaptionSuggestion(caption, '첫 번째', MAX);
assert.equal(caption, '첫 번째');
caption = appendCaptionSuggestion(caption, '두 번째', MAX);
assert.equal(caption, '첫 번째 두 번째');
caption = appendCaptionSuggestion(caption, '세 번째', MAX);
assert.equal(caption, '첫 번째 두 번째 세 번째');

// Max length is respected
assert.equal(appendCaptionSuggestion('abc', 'def', 5), 'abc d');
assert.equal(appendCaptionSuggestion('', 'hello world', 5), 'hello');
assert.equal(appendCaptionSuggestion('already full text!!', 'more', 10), 'already fu');
assert.equal(appendCaptionSuggestion('x', 'y', 0), '');
assert.equal(appendCaptionSuggestion('x', '', MAX), 'x');

console.log('caption-append: OK');
