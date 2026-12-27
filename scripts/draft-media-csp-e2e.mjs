/**
 * Draft media ACL + CSP without unsafe-eval.
 * Usage: BASE_URL=http://127.0.0.1:3000 node scripts/draft-media-csp-e2e.mjs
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
  return { res, json, text, cookie: next || cookie, headers: res.headers };
}

function uploadForm(caption) {
  const form = new FormData();
  form.append('caption', caption);
  form.append('image', new Blob([tinyPng()], { type: 'image/png' }), 'x.png');
  return form;
}

console.log('1) CSP must not include unsafe-eval');
{
  const home = await req('/');
  assert(home.res.ok, `home ${home.res.status}`);
  const csp = home.headers.get('content-security-policy') || '';
  assert(csp.length > 0, 'CSP present');
  assert(!csp.includes('unsafe-eval'), 'CSP must not include unsafe-eval');
  assert(csp.includes("script-src 'self' 'unsafe-inline'"), 'script-src keeps unsafe-inline for Next');
}

console.log('2) register author + viewer');
const authorReg = await req('/api/auth/register', {
  method: 'POST',
  body: {
    email: `dm_author_${stamp}@example.com`,
    password: 'password12',
    passwordConfirm: 'password12',
    nickname: `dma${String(stamp).slice(-7)}`,
  },
  headers: { 'x-forwarded-for': `198.51.100.${(stamp % 40) + 10}` },
});
assert(authorReg.res.ok, `author register ${authorReg.res.status} ${JSON.stringify(authorReg.json)}`);
const authorCookie = authorReg.cookie;

const viewerReg = await req('/api/auth/register', {
  method: 'POST',
  body: {
    email: `dm_viewer_${stamp}@example.com`,
    password: 'password12',
    passwordConfirm: 'password12',
    nickname: `dmv${String(stamp).slice(-7)}`,
  },
  headers: { 'x-forwarded-for': `198.51.100.${(stamp % 40) + 11}` },
});
assert(viewerReg.res.ok, `viewer register ${viewerReg.res.status}`);
const viewerCookie = viewerReg.cookie;

console.log('3) upload draft (unconfirmed) — author can read media, viewer cannot');
const upload = await req('/api/posts/today', {
  method: 'POST',
  form: uploadForm('draft media acl'),
  cookie: authorCookie,
});
assert(
  upload.res.ok || upload.res.status === 201,
  `upload ${upload.res.status} ${JSON.stringify(upload.json)}`,
);
const mediaId = upload.json.post?.imageUri?.match(/\/api\/media\/(.+)$/)?.[1];
assert(mediaId, `media id from ${JSON.stringify(upload.json)}`);

const authorMedia = await req(`/api/media/${mediaId}`, { cookie: authorCookie });
assert(authorMedia.res.ok, `author media ${authorMedia.res.status}`);
assert(
  (authorMedia.headers.get('content-type') || '').includes('image'),
  'author gets image bytes',
);

const viewerDraft = await req(`/api/media/${mediaId}`, { cookie: viewerCookie });
assert(viewerDraft.res.status === 403, `viewer draft media expected 403 got ${viewerDraft.res.status}`);

console.log('4) after confirm — today lock still hides media until viewer confirms');
const confirm = await req('/api/posts/today/confirm', {
  method: 'POST',
  body: {},
  cookie: authorCookie,
});
assert(confirm.res.ok, `confirm ${confirm.res.status} ${JSON.stringify(confirm.json)}`);

const viewerLocked = await req(`/api/media/${mediaId}`, { cookie: viewerCookie });
assert(
  viewerLocked.res.status === 403,
  `viewer locked media expected 403 got ${viewerLocked.res.status}`,
);

const viewerUpload = await req('/api/posts/today', {
  method: 'POST',
  form: uploadForm('viewer today'),
  cookie: viewerCookie,
});
assert(
  viewerUpload.res.ok || viewerUpload.res.status === 201,
  `viewer upload ${viewerUpload.res.status} ${JSON.stringify(viewerUpload.json)}`,
);
const viewerConfirm = await req('/api/posts/today/confirm', {
  method: 'POST',
  body: {},
  cookie: viewerCookie,
});
assert(viewerConfirm.res.ok, `viewer confirm ${viewerConfirm.res.status}`);

const viewerPublished = await req(`/api/media/${mediaId}`, { cookie: viewerCookie });
assert(
  viewerPublished.res.ok,
  `viewer published media ${viewerPublished.res.status} ${viewerPublished.text}`,
);
assert(viewerPublished.headers.get('etag'), 'media etag');
assert(
  (viewerPublished.headers.get('cache-control') || '').includes('private'),
  'media cache-control private',
);

console.log('DRAFT MEDIA + CSP E2E OK');
