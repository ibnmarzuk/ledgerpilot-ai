# LedgerPilot AI

**Know where your money is. Know what needs attention.**
AI-assisted financial operations for small businesses 

Invoices · customers · payments · explainable reconciliation · a grounded Finance Agent.

## Quick start

```bash
npm install
npm run dev        # http://localhost:3000  → /dashboard
npm test           # 33 tests (money, invoice status, reconciliation, agent, DB repository)
npm run build
```

No environment variables are required. Without them the app runs in **clearly-labelled demo mode** with fictional seeded data stored only in your browser (Settings → reset).

## Going live (all optional)

Copy `.env.example` to `.env.local`:

| Variable | Enables |
|---|---|
| `DATABASE_URL` + `ALLOW_UNAUTHENTICATED_DB=true` | Persist everything in Neon PostgreSQL via Drizzle (`npm run db:migrate` first). Both are required: sign-in is not wired yet, so writes stay off unless you opt in. `DEMO_SEED=true` seeds the fictional business. |
| `GEMINI_API_KEY` (+ `GEMINI_MODEL`) | Receipt extraction + Finance Agent wording |
| `CLERK_SECRET_KEY` + `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | Sign-in / sign-up. With `DATABASE_URL`, each signed-in user gets a private workspace (created empty); signed-out visitors keep the browser-only demo. |

Deploy on Vercel as a standard Next.js app.

## Trust model

- Matching is **deterministic and explained**; AI never confirms or creates a transaction.
- Every consequential action needs an explicit confirmation and is audit-logged.
- Money is stored as integer minor units.

See [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

## Status — implemented vs remaining

**Implemented & verified** (typecheck, build, 23 unit tests, scripted browser run over all routes and key flows, mobile overflow checks): all 8 routes + invoice/customer detail, invoice creation with validation, partial payments, reconciliation (confirm / reject / manual link / bulk), Finance Agent (demo + Gemini path), reports + CSV, settings, notifications, responsive shell.

**Not yet done / honest gaps**
- The database layer is implemented (`src/server/repo.ts`, `/api/workspace`) and tested against real Postgres semantics via embedded PGlite (10 repository tests + browser e2e). It has **not** been run against a live Neon database yet. Neon's HTTP driver has no interactive transactions, so multi-step writes use guarded statements instead.
- Clerk is integrated (middleware, sign-in/up pages, per-user workspaces, tested at the repository level) but the sign-in flow itself has **not been exercised end to end** yet. There is no multi-member/organization support: one user owns one business.
- `/api/agent` and `/api/extract-receipt` are still callable without an account; add sign-in or rate limiting before relying on a paid Gemini key.
- Gemini paths (`/api/agent`, `/api/extract-receipt`) are implemented but **untested against the real API** (no key available).
- No email/PDF, bank feeds, multi-currency, rate limiting or role permissions.
- Workspace date is pinned to 2026-12-07 in demo mode so seeded overdue states are stable.
