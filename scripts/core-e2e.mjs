/**
 * Core product E2E: register → upload → feed → like → comment → profile → logout → login
 * Also verifies login rate limit still returns 429 under abuse.
 */
const BASE = (process.env.BASE_URL || 'http://127.0.0.1:3000').replace(/\/$/, '');

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

function tinyPng() {
  // 1x1 PNG
  return Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
    'base64',
  );
}

async function req(pathname, { method = 'GET', body, cookie, form } = {}) {
  const headers = {};
  if (cookie) headers.cookie = cookie;
  let payload = body;
  if (form) {
    payload = form;
  } else if (body !== undefined) {
    headers['content-type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  const res = await fetch(`${BASE}${pathname}`, { method, headers, body: payload });
  const setCookie = res.headers.getSetCookie?.() || [];
  const nextCookie =
    setCookie.map((c) => c.split(';')[0]).join('; ') || cookie || '';
  const text = await res.text();
  let json = {};
  try {
    json = JSON.parse(text);
  } catch {
    /* ignore */
  }
  return { res, json, cookie: nextCookie, text };
}

const stamp = Date.now();
const email = `core_${stamp}@example.com`;
const password = 'password12345';
const nickname = `core${String(stamp).slice(-8)}`;

console.log('register');
let { res, json, cookie } = await req('/api/auth/register', {
  method: 'POST',
  body: { email, password, passwordConfirm: password, nickname },
});
assert(res.ok, `register ${res.status} ${JSON.stringify(json)}`);
assert(cookie.includes('odos_session'), 'session cookie');
assert(
  json.user?.nickname === nickname || json.user?.username === nickname,
  'nickname set',
);

console.log('upload today');
const form = new FormData();
form.append('caption', '하루 한 장 e2e');
form.append(
  'image',
  new Blob([tinyPng()], { type: 'image/png' }),
  'shot.png',
);
({ res, json, cookie } = await req('/api/posts/today', { method: 'POST', form, cookie }));
assert(res.ok, `upload ${res.status} ${JSON.stringify(json)}`);
const postId = json.post?.id;
assert(postId, 'post id');

console.log('feed');
({ res, json } = await req('/api/feed', { cookie }));
assert(res.ok, `feed ${res.status}`);
assert((json.posts || []).some((p) => p.id === postId), 'feed contains post');

console.log('like');
({ res, json } = await req(`/api/posts/${postId}/like`, { method: 'POST', body: {}, cookie }));
assert(res.ok, `like ${res.status} ${JSON.stringify(json)}`);

console.log('comment');
({ res, json } = await req(`/api/posts/${postId}/comments`, {
  method: 'POST',
  body: { text: '멋져요' },
  cookie,
}));
assert(res.ok, `comment ${res.status} ${JSON.stringify(json)}`);

console.log('profile');
({ res, json } = await req('/api/profile', { cookie }));
assert(res.ok, `profile ${res.status}`);

console.log('logout + login');
await req('/api/auth/logout', { method: 'POST', body: {}, cookie });
({ res, json, cookie } = await req('/api/auth/login', {
  method: 'POST',
  body: { email, password },
}));
assert(res.ok, `re-login ${res.status}`);

console.log('oauth providers');
({ res, json } = await req('/api/auth/oauth/providers'));
assert(res.ok && typeof json.google === 'boolean', 'providers');

console.log('login rate limit (expect eventual 429)');
let hit429 = false;
for (let i = 0; i < 25; i++) {
  const r = await req('/api/auth/login', {
    method: 'POST',
    body: { email: `rl_${stamp}@example.com`, password: 'wrong-password-xx' },
  });
  if (r.res.status === 429) {
    hit429 = true;
    break;
  }
}
assert(hit429, 'expected login 429 under rapid failures');

console.log('CORE E2E OK', { email, nickname, postId, providers: json });
