# LedgerPilot AI — PRD & Architecture

> Know where your money is. Know what needs attention.

## 1. Product requirements (concise)

**Users:** small businesses, freelancers, agencies, service providers.
**Problem:** money arrives with messy references; owners can't tell which invoices are really paid, partially paid, or at risk.
**Core loop:** invoice → receive payment/receipt → reconcile → understand position → act.

| Area | v0.1 scope (this session) |
|---|---|
| Invoices | list, search, status filters, create (line items, tax, due date), detail, issue draft, record payment |
| Customers | list, search, profile, invoice history, outstanding balances, create |
| Payments | records, methods, status (completed/pending/failed), linked invoice, partial payments, details drawer |
| Reconciliation | deterministic suggestions (exact / possible / partial / none), explanations, human confirm/reject, manual link, bulk-confirm exact |
| Finance Agent | grounded Q&A over workspace data, demo mode, optional Gemini narration, action proposals gated by confirmation |
| Reports | AR aging, billed vs collected, revenue by customer, method mix, CSV export |
| Settings | business profile, integration status, audit log, export/reset demo data |

**Non-goals (v0.1):** email delivery, bank-feed integration, multi-currency, roles/permissions UI, PDF generation.

## 2. Guiding principles

1. **Money is integers.** All amounts are minor units (cents). Tax uses basis points with half-up rounding. Floats are display-only. (`src/lib/money.ts`)
2. **AI never decides money.** Matching is rule-based and explainable. Gemini may (a) extract a *draft* from a receipt and (b) re-word facts already computed by the engine. It cannot confirm, create or change a transaction. (`src/services/reconciliation.ts`, `src/ai/`)
3. **Humans confirm consequential actions.** Every match and bulk action passes through `ConfirmDialog`; the store re-validates against current state and writes an audit entry.
4. **Demo is honest.** No keys → demo mode, clearly labelled everywhere, no external model is called or implied.
5. **Secrets stay on the server.** No `NEXT_PUBLIC_` secrets; the browser only learns booleans via `/api/status`.

## 3. Architecture

```
src/
  app/                 Next.js App Router
    (app)/             shell layout + routes: dashboard, invoices(+new,[id]), customers(+[id]),
                       payments, reconciliation, finance-agent, reports, settings
    api/               status · agent (optional Gemini narration) · extract-receipt
  components/
    ui/                shadcn-style primitives (Radix + CVA): button, card, badge, form, dialog, popover, table, toast
    layout/            sidebar, topbar, mobile nav, notifications, logo
    shared/            page-header, stat-card, status badges, confirm-dialog, empty-state, search
  features/            screen-level modules (dashboard, invoices, customers, payments, reconciliation,
                       finance-agent, reports, settings) + workspace store + demo seed
  services/            PURE domain logic — finance, reconciliation, insights, agent (unit-tested)
  ai/                  Gemini transport + prompts (server-only)
  db/                  Drizzle schema + lazy Neon client (server-only)
  validation/          zod schemas shared by forms and API routes
  lib/ types/ config/  utilities, domain types, site/nav config
drizzle/               generated SQL migration
```

### Data flow (demo mode)
`WorkspaceProvider` (React state + localStorage) → pure `services/*` derive views (invoice status, aging, suggestions) → feature components render. Actions compute next state synchronously from a ref, publish to React, and append audit logs.

### Data flow (production mode — prepared)
Same action surface maps to Drizzle queries in server actions/route handlers, scoped by `business_id` from the Clerk session. `getDb()` returns `null` when `DATABASE_URL` is absent, so callers must handle demo mode explicitly.

### Invoice status
Stored: `draft | issued | void`. **Displayed status is derived** from totals, completed payments and due date:
`draft` → `paid` (balance 0) → `overdue` (past due, balance > 0) → `partially_paid` → `pending`.

### Reconciliation scoring (max 100)
| Signal | Points |
|---|---|
| Invoice number in reference/narration | +50 |
| Amount = open balance | +30 (or +15 if = original total) |
| Payer = customer (linked or strong name match) | +20 (weak overlap +10) |
| Partial payment with another signal | +10 |
| Payment dated before invoice | −20 |

`exact` = balance match and score ≥ 80 · `partial` = below balance · `possible` = rest ≥ 30 · otherwise unmatched. Overpayments are never confirmable.

## 4. Database

Tables: `businesses, users, customers, invoices, invoice_items, payments, documents, reconciliation_matches, agent_runs, audit_logs` — UUID keys, `business_id` ownership on tenant tables, FK constraints, composite/partial indexes (e.g. unmatched-payments queue), `timestamptz` audit columns, integer money columns. Migration: `drizzle/0000_init.sql` (`npm run db:generate` / `db:migrate`).

## 5. Security notes
- Inputs validated with zod on forms and API routes; uploads allow-listed by MIME and capped at 4 MB.
- API keys read only on the server; Gemini key sent via header, upstream error bodies never echoed.
- CSV export neutralises spreadsheet formula injection.
- **Not yet done:** auth enforcement, per-tenant row scoping, rate limiting (see README "Remaining work").
