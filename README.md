# One Day One Shot

Instagram-homage SNS — **one photo a day (KST)**.

Repo / package folder remains `haru-hanjang`. Live private URL:
https://haru-hanjang.apps.grok.bot

## Web (published)

The published web app is **Next.js** with server APIs and one Cursor Postgres database.

```bash
npm install
npm run dev          # http://localhost:3000 (PGlite when DATABASE_URL unset)
npm run typecheck
npm run build        # next build + migrate (migrate no-ops without DATABASE_URL)
npm run start
```

### Security

- Email signup/login with **scrypt** password hashes on the server
- Optional **Google / Apple** OAuth (OIDC): state + nonce, id_token JWKS verification, same httpOnly scrypt sessions
- Buttons appear only when the matching env vars are set (see Steve setup in the OAuth PR)
- **httpOnly** session cookies (no password digests in localStorage)
- Posts, likes, comments, profile, and media require a valid session
- One post per user per KST day; users can only mutate their own today post
- Images stored in Postgres (`media` table), served via `/api/media/:id`

### Design

Dark-studio mobile UI with sunglasses brand mark, IG-like auth, Grand Hotel script wordmark + Nanum Square Round Hangul UI.

## Native (Expo)

Previous Expo Router screens live under `native/app/` for a future mobile path:

```bash
npm run expo:start
```

## Typography

- **Grand Hotel** (SIL OFL 1.1) — English brand wordmark (“One Day One Shot”). Via `next/font/google` (self-hosted) + `assets/fonts/GrandHotel-Regular.ttf`. License: `licenses/OFL-GrandHotel.txt`.
- **Nanum Square Round** (SIL OFL 1.1) — app UI / Hangul. Via `next/font/local` + `web-public/fonts/*.woff2`. License: `licenses/OFL-NanumSquareRound.txt`.

CSP keeps `font-src 'self' data:` and `style-src 'self' 'unsafe-inline'` — no fonts.googleapis.com / gstatic CDN at runtime.
