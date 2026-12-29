/**
 * Round-3 security: hidden likes, security headers, caps env presence, verify gate off without Resend.
 * Usage: BASE_URL=http://127.0.0.1:3000 node scripts/security-round3-e2e.mjs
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

function formHideLikes(caption) {
  const form = new FormData();
  form.append('caption', caption);
  form.append('hideLikeCount', '1');
  form.append('image', new Blob([tinyPng()], { type: 'image/png' }), 'x.png');
  return form;
}

console.log('1) security headers');
{
  const home = await req('/');
  assert(home.res.ok, `home ${home.res.status}`);
  const csp = home.headers.get('content-security-policy') || '';
  assert(csp.includes("frame-ancestors 'none'"), 'CSP frame-ancestors');
  assert(!csp.includes('unsafe-eval'), 'CSP must not include unsafe-eval');
  assert(csp.includes('accounts.google.com'), 'CSP allows Google OAuth');
  assert(csp.includes('appleid.apple.com'), 'CSP allows Apple OAuth');
  assert(home.headers.get('x-content-type-options') === 'nosniff', 'nosniff');
  assert((home.headers.get('referrer-policy') || '').includes('strict-origin'), 'referrer');
  assert(home.headers.get('x-frame-options') === 'DENY', 'xfo');
  assert((home.headers.get('strict-transport-security') || '').includes('max-age'), 'hsts');
  assert((home.headers.get('permissions-policy') || '').includes('camera='), 'permissions');
}

console.log('2) register author + viewer (Resend unset → can post)');
const authorEmail = `r3_author_${stamp}@example.com`;
const authorUser = `r3a${String(stamp).slice(-7)}`;
const authorReg = await req('/api/auth/register', {
  method: 'POST',
  body: {
    email: authorEmail,
    password: 'password12',
    passwordConfirm: 'password12',
    nickname: authorUser,
  },
  headers: { 'x-forwarded-for': `203.0.113.${(stamp % 40) + 10}` },
});
assert(authorReg.res.ok, `author register ${authorReg.res.status} ${JSON.stringify(authorReg.json)}`);
assert(authorReg.json.verificationRequired === false, 'verification off without key');
const authorCookie = authorReg.cookie;

const upload = await req('/api/posts/today', {
  method: 'POST',
  form: formHideLikes('hidden likes'),
  cookie: authorCookie,
});
assert(
  upload.res.ok || upload.res.status === 201,
  `author upload ${upload.res.status} ${JSON.stringify(upload.json)}`,
);
const postId = upload.json.post?.id;
assert(postId, 'post id');

const authorLike = await req(`/api/posts/${postId}/like`, {
  method: 'POST',
  body: {},
  cookie: authorCookie,
});
assert(authorLike.res.ok, `author like ${authorLike.res.status}`);
assert(typeof authorLike.json.likeCount === 'number', 'author can see likeCount');

console.log('3) viewer must not receive likeCount when hidden');
const viewerEmail = `r3_viewer_${stamp}@example.com`;
const viewerUser = `r3v${String(stamp).slice(-7)}`;
const viewerReg = await req('/api/auth/register', {
  method: 'POST',
  body: {
    email: viewerEmail,
    password: 'password12',
    passwordConfirm: 'password12',
    nickname: viewerUser,
  },
  headers: { 'x-forwarded-for': `203.0.113.${(stamp % 40) + 11}` },
});
assert(viewerReg.res.ok, `viewer register ${viewerReg.res.status}`);
const viewerCookie = viewerReg.cookie;

// Unconfirmed today posts stay private to the author.
const followAuthor = await req('/api/follows', {
  method: 'POST',
  body: { userId: authorReg.json.user?.id },
  cookie: viewerCookie,
});
assert(followAuthor.res.ok, `follow author ${followAuthor.res.status} ${JSON.stringify(followAuthor.json)}`);
const storiesBeforeConfirm = await req('/api/stories', { cookie: viewerCookie });
assert(storiesBeforeConfirm.res.ok, `stories pre-confirm ${storiesBeforeConfirm.res.status}`);
const authorStoryDraft = (storiesBeforeConfirm.json.stories || []).find(
  (s) => s.userId === authorReg.json.user?.id,
);
assert(authorStoryDraft, 'followed author appears in stories');
assert(
  authorStoryDraft.hasTodayPost === false,
  'stories must not reveal unconfirmed today post',
);

const feedBeforeConfirm = await req('/api/feed', { cookie: viewerCookie });
assert(feedBeforeConfirm.res.ok, `feed pre-confirm ${feedBeforeConfirm.res.status}`);
assert(
  !(feedBeforeConfirm.json.posts || []).some((p) => p.id === postId),
  'viewer must not see unconfirmed post',
);

const viewerLikeDraft = await req(`/api/posts/${postId}/like`, {
  method: 'POST',
  body: {},
  cookie: viewerCookie,
});
assert(
  viewerLikeDraft.res.status === 404,
  `viewer like draft expected 404 got ${viewerLikeDraft.res.status}`,
);

const viewerCommentDraft = await req(`/api/posts/${postId}/comments`, {
  method: 'POST',
  body: { text: 'too early' },
  cookie: viewerCookie,
});
assert(
  viewerCommentDraft.res.status === 404,
  `viewer comment draft expected 404 got ${viewerCommentDraft.res.status}`,
);

const viewerCommentsGetDraft = await req(`/api/posts/${postId}/comments`, {
  cookie: viewerCookie,
});
assert(
  viewerCommentsGetDraft.res.status === 404,
  `viewer get comments draft expected 404 got ${viewerCommentsGetDraft.res.status}`,
);

const confirm = await req('/api/posts/today/confirm', {
  method: 'POST',
  body: {},
  cookie: authorCookie,
});
assert(confirm.res.ok, `confirm ${confirm.res.status} ${JSON.stringify(confirm.json)}`);

const storiesAfterConfirm = await req('/api/stories', { cookie: viewerCookie });
assert(storiesAfterConfirm.res.ok, `stories post-confirm ${storiesAfterConfirm.res.status}`);
const authorStoryLive = (storiesAfterConfirm.json.stories || []).find(
  (s) => s.userId === authorReg.json.user?.id,
);
assert(authorStoryLive?.hasTodayPost === true, 'stories show confirmed today post');

// The feed only returns locked placeholders until the viewer confirms their own today shot.
const lockedFeed = await req('/api/feed', { cookie: viewerCookie });
const lockedPost = (lockedFeed.json.posts || []).find((p) => p.id === postId);
assert(lockedPost?.locked === true, 'post is locked before viewer records today');
assert(!Object.prototype.hasOwnProperty.call(lockedPost, 'likeCount'), 'likeCount omitted while locked');

const viewerUpload = await req('/api/posts/today', {
  method: 'POST',
  form: formHideLikes('viewer today'),
  cookie: viewerCookie,
});
assert(viewerUpload.res.ok, `viewer upload ${viewerUpload.res.status}`);
const viewerConfirm = await req('/api/posts/today/confirm', {
  method: 'POST',
  body: {},
  cookie: viewerCookie,
});
assert(viewerConfirm.res.ok, `viewer confirm ${viewerConfirm.res.status}`);

const feed = await req('/api/feed', { cookie: viewerCookie });
assert(feed.res.ok, `feed ${feed.res.status}`);
const hidden = (feed.json.posts || []).find((p) => p.id === postId);
assert(hidden, 'viewer sees confirmed post');
assert(hidden.hideLikeCount === true, 'hideLikeCount flag');
assert(!Object.prototype.hasOwnProperty.call(hidden, 'likeCount'), 'likeCount omitted for viewer');

const viewerLike = await req(`/api/posts/${postId}/like`, {
  method: 'POST',
  body: {},
  cookie: viewerCookie,
});
assert(viewerLike.res.ok, `viewer like ${viewerLike.res.status}`);
assert(typeof viewerLike.json.likedByMe === 'boolean', 'likedByMe present');
assert(
  !Object.prototype.hasOwnProperty.call(viewerLike.json, 'likeCount'),
  'likeCount omitted on like toggle',
);

console.log('4) me exposes verificationRequired=false without Resend');
const me = await req('/api/auth/me', { cookie: authorCookie });
assert(me.res.ok, 'me');
assert(me.json.verificationRequired === false, 'verificationRequired false');

console.log('5) resend-verification skipped without Resend');
const resend = await req('/api/auth/resend-verification', {
  method: 'POST',
  body: {},
  cookie: authorCookie,
});
assert(resend.res.ok, `resend ${resend.res.status}`);
assert(resend.json.skipped === true || resend.json.ok === true, 'resend skipped/ok');

console.log('SECURITY ROUND3 E2E OK');
