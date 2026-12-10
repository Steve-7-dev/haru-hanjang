/**
 * Like/comment auth: confirm gate for non-authors + Resend engage gate when enabled.
 * Usage: BASE_URL=http://127.0.0.1:3000 node scripts/like-comment-auth-e2e.mjs
 *
 * Optional Resend-on child server (after `npm run build`):
 *   SKIP_RESEND_CHILD=1 to skip the child-process Resend gate check.
 */
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { setTimeout as sleep } from 'node:timers/promises';

const require = createRequire(import.meta.url);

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

async function req(base, path, { method = 'GET', body, cookie, form, headers = {} } = {}) {
  const h = { ...headers };
  let payload;
  if (form) payload = form;
  else if (body !== undefined) {
    h['content-type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  if (cookie) h.cookie = cookie;
  const res = await fetch(`${base}${path}`, { method, headers: h, body: payload });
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

function uploadForm(caption) {
  const form = new FormData();
  form.append('caption', caption);
  form.append('image', new Blob([tinyPng()], { type: 'image/png' }), 'x.png');
  return form;
}

console.log('1) Resend off — viewer cannot like/comment unconfirmed posts');
const authorReg = await req(BASE, '/api/auth/register', {
  method: 'POST',
  body: {
    email: `lc_author_${stamp}@example.com`,
    password: 'password12',
    passwordConfirm: 'password12',
    nickname: `lca${String(stamp).slice(-7)}`,
  },
  headers: { 'x-forwarded-for': `203.0.113.${(stamp % 40) + 20}` },
});
assert(authorReg.res.ok, `author register ${authorReg.res.status} ${JSON.stringify(authorReg.json)}`);
assert(authorReg.json.verificationRequired === false, 'verification off without Resend');
const authorCookie = authorReg.cookie;

const viewerReg = await req(BASE, '/api/auth/register', {
  method: 'POST',
  body: {
    email: `lc_viewer_${stamp}@example.com`,
    password: 'password12',
    passwordConfirm: 'password12',
    nickname: `lcv${String(stamp).slice(-7)}`,
  },
  headers: { 'x-forwarded-for': `203.0.113.${(stamp % 40) + 21}` },
});
assert(viewerReg.res.ok, `viewer register ${viewerReg.res.status}`);
const viewerCookie = viewerReg.cookie;

const upload = await req(BASE, '/api/posts/today', {
  method: 'POST',
  form: uploadForm('like comment auth'),
  cookie: authorCookie,
});
assert(
  upload.res.ok || upload.res.status === 201,
  `upload ${upload.res.status} ${JSON.stringify(upload.json)}`,
);
const postId = upload.json.post?.id;
assert(postId, 'post id');

const authorLikeDraft = await req(BASE, `/api/posts/${postId}/like`, {
  method: 'POST',
  body: {},
  cookie: authorCookie,
});
assert(authorLikeDraft.res.ok, `author may like own draft ${authorLikeDraft.res.status}`);

for (const [label, call] of [
  [
    'viewer like draft',
    () =>
      req(BASE, `/api/posts/${postId}/like`, {
        method: 'POST',
        body: {},
        cookie: viewerCookie,
      }),
  ],
  [
    'viewer comment draft',
    () =>
      req(BASE, `/api/posts/${postId}/comments`, {
        method: 'POST',
        body: { text: 'nope' },
        cookie: viewerCookie,
      }),
  ],
  [
    'viewer get comments draft',
    () => req(BASE, `/api/posts/${postId}/comments`, { cookie: viewerCookie }),
  ],
]) {
  const result = await call();
  assert(result.res.status === 404, `${label} expected 404 got ${result.res.status}`);
}

const confirm = await req(BASE, '/api/posts/today/confirm', {
  method: 'POST',
  body: {},
  cookie: authorCookie,
});
assert(confirm.res.ok, `confirm ${confirm.res.status}`);

const viewerLike = await req(BASE, `/api/posts/${postId}/like`, {
  method: 'POST',
  body: {},
  cookie: viewerCookie,
});
assert(viewerLike.res.ok, `viewer like after confirm ${viewerLike.res.status}`);

const viewerComment = await req(BASE, `/api/posts/${postId}/comments`, {
  method: 'POST',
  body: { text: 'ok after confirm' },
  cookie: viewerCookie,
});
assert(
  viewerComment.res.ok || viewerComment.res.status === 201,
  `viewer comment after confirm ${viewerComment.res.status}`,
);

console.log('2) Resend off — missing post still 404 (engage gate inactive)');
const missing = await req(BASE, '/api/posts/p_missing_like_comment/like', {
  method: 'POST',
  body: {},
  cookie: viewerCookie,
});
assert(missing.res.status === 404, `missing like expected 404 got ${missing.res.status}`);
assert(missing.json?.code !== 'email_unverified', 'must not claim email_unverified when Resend off');

if (process.env.SKIP_RESEND_CHILD === '1') {
  console.log('LIKE/COMMENT AUTH E2E OK (skipped Resend child)');
  process.exit(0);
}

console.log('3) Resend on — unverified users blocked from like/comment (child server)');
const childPort = 3017;
const childBase = `http://127.0.0.1:${childPort}`;
const child = spawn(
  process.execPath,
  [require.resolve('next/dist/bin/next'), 'start', '-p', String(childPort)],
  {
    cwd: process.cwd(),
    env: {
      ...process.env,
      PORT: String(childPort),
      RESEND_API_KEY: 're_test_fake_key_for_gate',
      RESEND_FROM: 'Haru <onboarding@resend.dev>',
      DATABASE_URL: '',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  },
);

let childReady = false;
const onData = (buf) => {
  const s = buf.toString();
  if (s.includes('Ready') || s.includes('started') || s.includes(`:${childPort}`)) {
    childReady = true;
  }
};
child.stdout.on('data', onData);
child.stderr.on('data', onData);

try {
  for (let i = 0; i < 60 && !childReady; i++) {
    try {
      const probe = await fetch(childBase + '/');
      if (probe.status > 0) {
        childReady = true;
        break;
      }
    } catch {
      /* wait */
    }
    await sleep(500);
  }
  assert(childReady, 'Resend child server failed to start');

  const unverified = await req(childBase, '/api/auth/register', {
    method: 'POST',
    body: {
      email: `lc_unverified_${stamp}@example.com`,
      password: 'password12',
      passwordConfirm: 'password12',
      nickname: `lcu${String(stamp).slice(-7)}`,
    },
    headers: { 'x-forwarded-for': `198.51.100.${(stamp % 40) + 30}` },
  });
  assert(
    unverified.res.ok,
    `unverified register ${unverified.res.status} ${JSON.stringify(unverified.json)}`,
  );
  assert(unverified.json.verificationRequired === true, 'verificationRequired when Resend on');
  assert(unverified.json.user?.emailVerified === false, 'user starts unverified');
  const cookie = unverified.cookie;

  const likeBlocked = await req(childBase, '/api/posts/p_any/like', {
    method: 'POST',
    body: {},
    cookie,
  });
  assert(likeBlocked.res.status === 403, `like gate expected 403 got ${likeBlocked.res.status}`);
  assert(likeBlocked.json?.code === 'email_unverified', 'like code email_unverified');

  const commentBlocked = await req(childBase, '/api/posts/p_any/comments', {
    method: 'POST',
    body: { text: 'blocked' },
    cookie,
  });
  assert(
    commentBlocked.res.status === 403,
    `comment gate expected 403 got ${commentBlocked.res.status}`,
  );
  assert(commentBlocked.json?.code === 'email_unverified', 'comment code email_unverified');

  console.log('LIKE/COMMENT AUTH E2E OK');
} finally {
  child.kill('SIGTERM');
  await sleep(300);
  try {
    child.kill('SIGKILL');
  } catch {
    /* ignore */
  }
}
