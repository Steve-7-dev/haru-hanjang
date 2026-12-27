This is a Next.js web application for 하루한장. Prioritize mobile-first UI, performance, and the App Router.

## Commands

```bash
npm run dev          # http://localhost:3000
npm run lint
npm run typecheck
npx tsc --noEmit
npm run build
```

Run lint and typecheck before declaring any task done.

## Navigation & Routing

- Routes live in `app/`. Every `page.tsx` is a screen; `layout.tsx` files define shared chrome.
- Keep non-route code (components, hooks, utils) outside `app/`.
- Import `Link`, `redirect`, and `useLocalSearchParams`/`useRouter` from Next.js (`next/link`, `next/navigation`).

## Data & media

- Session cookies are httpOnly. API routes live under `app/api/`.
- Photos are stored in Postgres and served from `/api/media/:id` with optional `?w=128|256|640` thumbnails.
