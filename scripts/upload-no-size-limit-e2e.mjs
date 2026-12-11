/**
 * Uploads have no app-level size cap; content sniffing still rejects non-images.
 * Usage: BASE_URL=http://127.0.0.1:3000 node scripts/upload-no-size-limit-e2e.mjs
 */
const BASE = (process.env.BASE_URL || 'http://127.0.0.1:3000').replace(/\/$/, '');
const stamp = Date.now();

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

function tinyPng() {
  return Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
    'base64',
  );
}

/** Valid PNG header followed by padding, so the server's magic-byte sniff accepts it. */
function bigPng(bytes) {
  const out = Buffer.alloc(bytes);
  tinyPng().copy(out, 0);
  return out;
}

async function req(path, { method = 'GET', body, cookie, form, headers = {} } = {}) {
  const h = { ...headers };
  let payload;
  if (form) payload = form;
  else if (body !== undefined) {
    h['content-type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  if (cookie) h.cookie = cookie;
  const res = await fetch(`${BASE}${path}`, { method, headers: h, body: payload });
  const buf = Buffer.from(await res.arrayBuffer());
  let json = null;
  try {
    json = JSON.parse(buf.toString('utf8'));
  } catch {
    /* ignore */
  }
  const set = res.headers.getSetCookie?.() || [];
  const next = set.map((c) => c.split(';')[0]).join('; ') || cookie || '';
  return { res, json, buf, cookie: next || cookie, headers: res.headers };
}

function uploadForm(data, type, name) {
  const form = new FormData();
  form.append('caption', 'big upload');
  form.append('image', new Blob([data], { type }), name);
  return form;
}

console.log('1) register');
const reg = await req('/api/auth/register', {
  method: 'POST',
  body: {
    email: `big_${stamp}@example.com`,
    password: 'password12',
    passwordConfirm: 'password12',
    nickname: `big${String(stamp).slice(-7)}`,
  },
  headers: { 'x-forwarded-for': `198.51.100.${(stamp % 40) + 60}` },
});
assert(reg.res.ok, `register ${reg.res.status} ${JSON.stringify(reg.json)}`);
const cookie = reg.cookie;

console.log('2) non-image bytes labelled image/png are still rejected');
const fake = await req('/api/posts/today', {
  method: 'POST',
  form: uploadForm(Buffer.alloc(6 * 1024 * 1024, 0x41), 'image/png', 'fake.png'),
  cookie,
});
assert(fake.res.status === 400, `fake image expected 400 got ${fake.res.status}`);

console.log('3) 12MB image (above the old 4MB cap) uploads');
const size = 12 * 1024 * 1024;
const up = await req('/api/posts/today', {
  method: 'POST',
  form: uploadForm(bigPng(size), 'image/png', 'big.png'),
  cookie,
});
assert(up.res.ok, `big upload ${up.res.status} ${JSON.stringify(up.json)}`);
const mediaId = up.json?.post?.imageUri?.match(/\/api\/media\/(.+)$/)?.[1];
assert(mediaId, `media id from ${JSON.stringify(up.json)}`);

const media = await req(`/api/media/${mediaId}`, { cookie });
assert(media.res.ok, `media ${media.res.status}`);
assert(media.buf.length === size, `stored ${media.buf.length} bytes, expected ${size}`);

console.log('UPLOAD NO SIZE LIMIT E2E OK');
