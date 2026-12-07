# LedgerPilot AI

**Know where your money is. Know what needs attention.**
AI-assisted financial operations for small businesses — built for Zura Hack 2026.

Invoices · customers · payments · explainable reconciliation · a grounded Finance Agent.

## Quick start

```bash
npm install
npm run dev        # http://localhost:3000  → /dashboard
npm test           # 23 unit tests (money, invoice status, reconciliation, agent)
npm run build
```

No environment variables are required. Without them the app runs in **clearly-labelled demo mode** with fictional seeded data stored only in your browser (Settings → reset).

## Going live (all optional)

Copy `.env.example` to `.env.local`:

| Variable | Enables |
|---|---|
| `DATABASE_URL` | Neon PostgreSQL via Drizzle (`npm run db:migrate`) |
| `GEMINI_API_KEY` (+ `GEMINI_MODEL`) | Receipt extraction + Finance Agent wording |
| `CLERK_*` | Authentication (not yet wired) |

Deploy on Vercel as a standard Next.js app.

## Trust model

- Matching is **deterministic and explained**; AI never confirms or creates a transaction.
- Every consequential action needs an explicit confirmation and is audit-logged.
- Money is stored as integer minor units.

See [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

## Status — implemented vs remaining

**Implemented & verified** (typecheck, build, 23 unit tests, scripted browser run over all routes and key flows, mobile overflow checks): all 8 routes + invoice/customer detail, invoice creation with validation, partial payments, reconciliation (confirm / reject / manual link / bulk), Finance Agent (demo + Gemini path), reports + CSV, settings, notifications, responsive shell.

**Not yet done / honest gaps**
- Database layer is schema + migration only; the UI runs on the local demo store. Not tested against a live Neon database.
- Clerk auth is not integrated; there is a single demo operator.
- Gemini paths (`/api/agent`, `/api/extract-receipt`) are implemented but **untested against the real API** (no key available).
- No email/PDF, bank feeds, multi-currency, rate limiting or role permissions.
- Workspace date is pinned to 2026-12-07 in demo mode so seeded overdue states are stable.
