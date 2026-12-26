# CaterPro API (caterpro-server)

Backend of CaterPro — **Express + TypeScript**, MongoDB **native driver** (no Mongoose/ODM),
Better Auth (MongoDB adapter + JWT plugin), Stripe, Google Gemini.

> Stage 03 deliverable: **project initialization only** — no business features yet.
> Design decisions live in [`../PROJECT_ARCHITECTURE.md`](../PROJECT_ARCHITECTURE.md).

## Requirements

- Node.js ≥ 20
- npm

## Setup

```bash
cd api
npm install
copy .env.example .env      # Windows (macOS/Linux: cp .env.example .env)
# fill in .env values — never commit .env
npm run dev                 # http://localhost:4000
```

The server **starts without credentials** in development: unconfigured services
(MongoDB, Better Auth, Stripe, Gemini) answer with a clear `503` until their
env vars exist. In production (`NODE_ENV=production`) missing required vars make
the process fail fast at startup.

## Scripts

| Script | What it does |
|---|---|
| `npm run dev` | TypeScript watch server (`tsx watch`) |
| `npm run build` | Compile to `dist/` (`tsc`) |
| `npm start` | Run the compiled build (`node dist/src/server.js`) |
| `npm run typecheck` | Type-check without emitting (`tsc --noEmit`) |

## Environment (`.env.example`)

| Variable | Purpose |
|---|---|
| `NODE_ENV`, `PORT`, `CORS_ORIGIN` | Server + allowed frontend origins (comma-separated) |
| `MONGODB_URI` | MongoDB Atlas connection string |
| `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL` | Better Auth signing secret (origin only, no path) |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Google OAuth (optional until configured) |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_CURRENCY` | Stripe hosted Checkout + webhook |
| `GEMINI_API_KEY` | Google Gemini (server-side only) |

No secret is ever hardcoded; `.env` is git-ignored.

## Structure (feature-based modular — §2)

```
api/
├── api/index.ts              # Vercel serverless entry → src/server.ts
├── vercel.json               # rewrites /api/* to the function
└── src/
    ├── server.ts             # Express app (CORS → raw body → Better Auth → routes → errors)
    ├── config/               # env.ts (typed, fail-fast in prod), db.ts (cached MongoClient), cors.ts
    ├── lib/                  # auth.ts (Better Auth), stripe.ts, gemini.ts, apiError.ts
    ├── middleware/           # requireAuth, requireRole, requireOwnership, validate, errorHandler
    ├── modules/<feature>/    # routes.ts → controller.ts → service.ts → validation.ts
    ├── db/                   # getDb()/getCollection() + read-only accessors
    ├── types/                # Role, AuthUser, Express request augmentation
    └── utils/                # asyncHandler
```

Rules:

- Feature code lives in `src/modules/<feature>/` only; shared config, middleware,
  database access and integrations stay outside `modules/`.
- Validation is **native TypeScript/JavaScript** (no Zod or other library) in each
  module's `validation.ts`, run by `middleware/validate.ts` for body, params and query.
- Business modules add `service.ts` + `validation.ts`; the `health` module has only
  routes + controller because it has no logic or input (no unnecessary files).

## Endpoints (current)

| Method | Path | Notes |
|---|---|---|
| GET | `/api/health` | `{ status: "ok", ... }` — startup/readiness check |
| * | `/api/auth/*` | Better Auth handler (register, sign-in, Google, session, JWT) — requires `MONGODB_URI` |

Everything else (users, categories, packages, bookings, payments, analytics,
reviews, AI) arrives in later stages per `PROJECT_ARCHITECTURE.md` §4.

## Deployment (Vercel)

- `api/index.ts` exports the Express app; `vercel.json` rewrites `/api/*` to it.
- Set the env vars from the table above in the Vercel project (production fails fast
  without them).
- Better Auth: `BETTER_AUTH_URL=https://<your-api-domain>` (origin only) and
  `BETTER_AUTH_SECRET` from `openssl rand -base64 32`.
- Frontend auth client: set `NEXT_PUBLIC_API_URL` (or its explicit override
  `NEXT_PUBLIC_BETTER_AUTH_URL`) to the API origin. Google sign-in additionally
  requires `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in the API project, with
  `https://<your-api-domain>/api/auth/callback/google` registered as an authorized
  redirect URI in Google Cloud.
- Stripe webhook URL: `https://<your-api-domain>/api/webhooks/stripe`
  (raw-body signature verification is already wired).

## Verification (no real credentials needed)

```bash
npm run typecheck   # 0 errors
npm run build       # emits dist/
npm start           # → listening on :4000, services report "missing"
curl http://localhost:4000/api/health   # 200 {"status":"ok",...}
```
