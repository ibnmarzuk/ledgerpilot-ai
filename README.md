# LedgerPilot AI

**Know where your money is. Know what needs attention.**
AI-assisted financial operations for small businesses.

Invoices · customers · payments · explainable payment matching · an assistant that answers from your own numbers.

Live: https://ledgerpilot-ai-theta.vercel.app

## What it does

- **Invoices and customers** with line items, tax, due dates and automatic status (draft, issued, partial, paid, overdue).
- **Payments**, including partial payments, with optional AI-assisted receipt reading (a draft you must review).
- **Match payments**: deterministic, explained scoring that suggests which invoice a payment belongs to. Nothing is applied until a person confirms it.
- **Assistant**: ask "who owes me money?" and get an answer computed from your data. Gemini may re-word it, but never reads or changes your records.
- **Reports** with CSV export, an audit log of every consequential action, and per-user private workspaces.

## Quick start

```bash
npm install
npm run dev        # http://localhost:3000
npm test           # money, invoices, matching, assistant, database repository, rate limiter
npm run build
```

No environment variables are needed. Without them the app runs in a clearly labelled **preview mode** with fictional data kept only in your browser.

## Configuration

Copy `.env.example` to `.env.local`. Everything is optional and secrets stay on the server.

| Variable | Enables |
|---|---|
| `DATABASE_URL` | Neon PostgreSQL via Drizzle. The tables are created automatically on the first request to an empty database (`src/db/ensure-schema.ts`, safe to repeat). `pglite:<dir>` runs an embedded database for local work only. |
| `CLERK_SECRET_KEY` + `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | Sign-in and sign-up. With `DATABASE_URL`, every account gets its own empty business, and app pages require sign-in. |
| `GEMINI_API_KEY` (+ `GEMINI_MODEL`) | Assistant wording and receipt reading. Requires sign-in when accounts are on. |
| `ALLOW_UNAUTHENTICATED_DB=true` | Only for a deployment **without** Clerk: one shared database workspace. Ignored when Clerk is configured. |
| `DEMO_SEED=true` | Seeds the fictional "Kestrel Creative Studio" in that shared workspace only. |

### Admin

Set `{ "role": "admin" }` in a user's **public metadata** in the Clerk dashboard. That user gets an **Admin** page listing every account with sign-up date, last sign-in and record counts (never invoice or customer contents). Everyone else gets a 404 there.

### Sample data

New accounts start empty. The dashboard offers **Load sample data**, which fills an empty workspace with fictional customers, invoices and payments, dated relative to today so overdue and due-soon states look right. It refuses to run if the workspace already has any records, so it cannot mix fake data into real books. **Settings → Remove sample data** deletes the workspace contents (including anything added since) and is only offered when sample data was loaded.

### AI endpoint limits

`/api/agent` allows 20 requests per 10 minutes and `/api/extract-receipt` 8 per 10 minutes, per signed-in user (per IP when accounts are off); over the limit returns `429` with `Retry-After`. The counter is in memory, so on serverless hosting it applies per warm instance. It blunts abuse of a paid key but is not a global quota. Put a shared store such as Redis behind `src/server/rate-limit.ts` if you need a hard cap.

## Trust model

- Money is stored as integer minor units.
- Matching is deterministic and explained. The server re-scores every match from fresh data and never trusts the browser's suggestion.
- A payment can be applied to only one invoice, and can never push an invoice past its balance.
- AI never confirms, creates or edits a transaction. Every consequential action needs confirmation and is audit-logged.
- Inputs are validated with Zod on the server; secrets never reach the browser.

See [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

## Deploying

Standard Next.js app on Vercel. Set the variables above in the project settings. On Vercel's free plan, deployments triggered from git are blocked when the commit author is not the account owner, so this project is deployed with the Vercel API/connector from a given commit.

## Status

**Verified**: typecheck, production build, 39 automated tests (including 14 repository tests against real Postgres semantics via PGlite), and scripted browser runs: preview mode, a seeded database, an empty account, and loading and removing sample data. On the live deployment: sign-out redirects, `401` on AI endpoints when signed out, and capability flags.

**Honest gaps**
- The sign-in flow and a first signed-in write to the live Neon database were checked only up to the sign-in page. Test them with a real account.
- Gemini calls (assistant wording, receipt reading) have not been exercised against the live API from the development environment.
- Clerk is a development instance (shows a "Development mode" banner). A production instance and your own domain are needed for real users.
- One user owns one business. No teams, roles, email or PDF invoices, bank feeds or multi-currency.
- Rate limits are per server instance (see above).
