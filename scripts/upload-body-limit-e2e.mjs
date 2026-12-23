/**
 * Today's post upload rejects oversized bodies before unbounded buffering.
 * Usage: BASE_URL=http://127.0.0.1:3000 node scripts/upload-body-limit-e2e.mjs
 */
import http from 'node:http';

const BASE = (process.env.BASE_URL || 'http://127.0.0.1:3000').replace(/\/$/, '');
const stamp = Date.now();
const MAX_BODY = 400 * 1024 * 1024 + 1024 * 1024;

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

function tinyPng() {
  return Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
    'base64',
  );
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
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    /* ignore */
  }
  const set = res.headers.getSetCookie?.() || [];
  const next = set.map((c) => c.split(';')[0]).join('; ') || cookie || '';
  return { res, json, text, cookie: next || cookie };
}

function postWithDeclaredLength({ cookie, contentLength, body }) {
  const url = new URL('/api/posts/today', BASE);
  return new Promise((resolve, reject) => {
    const reqHttp = http.request(
      {
        hostname: url.hostname,
        port: url.port || 80,
        path: url.pathname,
        method: 'POST',
        headers: {
          cookie,
          'content-type': 'multipart/form-data; boundary=haru',
          'content-length': String(contentLength),
        },
      },
      (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          const text = Buffer.concat(chunks).toString('utf8');
          let json = null;
          try {
            json = JSON.parse(text);
          } catch {
            /* ignore */
          }
          resolve({ status: res.statusCode, json, text });
        });
      },
    );
    reqHttp.on('error', reject);
    reqHttp.setTimeout(8000, () => {
      reqHttp.destroy(new Error('oversized upload timed out'));
    });
    if (body) reqHttp.write(body);
    reqHttp.end();
  });
}

console.log('1) register');
const reg = await req('/api/auth/register', {
  method: 'POST',
  body: {
    email: `ubl_${stamp}@example.com`,
    password: 'password12',
    passwordConfirm: 'password12',
    nickname: `ubl${String(stamp).slice(-7)}`,
  },
  headers: { 'x-forwarded-for': `198.51.100.${(stamp % 40) + 80}` },
});
assert(reg.res.ok, `register ${reg.res.status} ${JSON.stringify(reg.json)}`);
const cookie = reg.cookie;

console.log('2) declared Content-Length above the body cap is 413');
const oversized = await postWithDeclaredLength({
  cookie,
  contentLength: MAX_BODY + 1,
  body: Buffer.from('--haru\r\n'),
});
assert(oversized.status === 413, `oversized expected 413 got ${oversized.status} ${oversized.text}`);

console.log('3) normal tiny image still uploads');
const form = new FormData();
form.append('caption', 'bounded upload');
form.append('image', new Blob([tinyPng()], { type: 'image/png' }), 'shot.png');
const up = await req('/api/posts/today', { method: 'POST', form, cookie });
assert(up.res.ok || up.res.status === 201, `tiny upload ${up.res.status} ${JSON.stringify(up.json)}`);

console.log('UPLOAD BODY LIMIT E2E OK');
