/**
 * Workspace repository — the database implementation of every workspace action.
 *
 * Server-only. Works with any Drizzle Postgres driver (Neon HTTP in production,
 * PGlite in tests/local). Business rules are enforced HERE, not in the browser:
 *   - totals are recomputed from line items (integer minor units)
 *   - a match is re-scored from fresh data; the client's suggestion is never trusted
 *   - a payment can be applied to at most one invoice (guarded UPDATE ... WHERE invoice_id IS NULL)
 *   - a payment can never push an invoice past its balance
 *
 * Note: the Neon HTTP driver has no interactive transactions, so multi-step writes
 * use ordered statements with guards and compensating deletes instead.
 */
import { and, asc, desc, eq, isNull, sql } from "drizzle-orm";
import type { PgDatabase } from "drizzle-orm/pg-core";
import { createSeedState } from "@/features/demo/seed";
import { DEMO_TODAY } from "@/lib/dates";
import { computeTotals, buildInvoiceViews, lineTotal, nextInvoiceNumber } from "@/services/finance";
import { manualSuggestion, scorePair } from "@/services/reconciliation";
import * as s from "@/db/schema";
import type {
  AgentRun,
  AuditLog,
  Business,
  Customer,
  Invoice,
  MatchSuggestion,
  Payment,
  ReconciliationMatch,
  WorkspaceState,
} from "@/types";
import type { CustomerInput, InvoiceInput, PaymentInput, SettingsInput } from "@/validation/schemas";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Db = PgDatabase<any, typeof s>;

export class RepoError extends Error {
  constructor(
    message: string,
    readonly status: 400 | 404 | 409 = 400,
  ) {
    super(message);
  }
}

const ACTOR = "Operator";
const iso = (d: Date | string) => (typeof d === "string" ? d : d.toISOString());
const day = (d: Date | string) => iso(d).slice(0, 10);

/* -------------------------------------------------------------------------- */
/* Business bootstrap                                                          */
/* -------------------------------------------------------------------------- */

export async function ensureBusiness(db: Db, opts: { seedDemo: boolean }): Promise<string> {
  const [existing] = await db.select({ id: s.businesses.id }).from(s.businesses).orderBy(asc(s.businesses.createdAt)).limit(1);
  if (existing) return existing.id;
  return opts.seedDemo ? seedDemoBusiness(db) : createEmptyBusiness(db);
}

async function createEmptyBusiness(db: Db): Promise<string> {
  const [b] = await db.insert(s.businesses).values({ name: "My Business", currency: "USD", defaultTaxBps: 0, paymentTermsDays: 14 }).returning({ id: s.businesses.id });
  return b!.id;
}

const MS_DAY = 86_400_000;

/** Shift a `YYYY-MM-DD` date or an ISO timestamp by whole days. */
function shiftIso(value: string, days: number): string {
  if (!days) return value;
  const d = new Date(value.length === 10 ? `${value}T00:00:00Z` : value);
  const out = new Date(d.getTime() + days * MS_DAY).toISOString();
  return value.length === 10 ? out.slice(0, 10) : out;
}

/** Insert the fictional demo workspace as a new business. */
export async function seedDemoBusiness(db: Db): Promise<string> {
  const seed = createSeedState();
  const [b] = await db
    .insert(s.businesses)
    .values({ name: seed.business.name, email: seed.business.email, currency: seed.business.currency, defaultTaxBps: seed.business.defaultTaxBps, paymentTermsDays: seed.business.paymentTermsDays })
    .returning({ id: s.businesses.id });
  await insertSeedRecords(db, b!.id, seed, 0);
  return b!.id;
}

/** Whole days between two `YYYY-MM-DD` dates (b - a). */
const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / MS_DAY);

export const SAMPLE_MARKER = "sample.loaded";

/**
 * Fill an EMPTY workspace with the fictional sample data, dated relative to `today` so
 * overdue / due-soon states look right. Refuses if the business already has any records, so
 * it can never mix fake data into real books. Leaves a marker in the audit log.
 */
export async function loadSampleData(db: Db, businessId: string, today: string): Promise<void> {
  const [c] = await db.select({ n: sql<number>`count(*)::int` }).from(s.customers).where(eq(s.customers.businessId, businessId));
  const [i] = await db.select({ n: sql<number>`count(*)::int` }).from(s.invoices).where(eq(s.invoices.businessId, businessId));
  const [p] = await db.select({ n: sql<number>`count(*)::int` }).from(s.payments).where(eq(s.payments.businessId, businessId));
  if ((c?.n ?? 0) + (i?.n ?? 0) + (p?.n ?? 0) > 0) throw new RepoError("Sample data can only be loaded into an empty workspace", 409);
  const seed = createSeedState();
  // Sample amounts are fictional numbers; label them in the workspace's own currency.
  const [biz] = await db.select({ currency: s.businesses.currency }).from(s.businesses).where(eq(s.businesses.id, businessId));
  if (biz) seed.business.currency = biz.currency;
  await insertSeedRecords(db, businessId, seed, daysBetween(DEMO_TODAY, today));
  await db.insert(s.auditLogs).values({ businessId, action: SAMPLE_MARKER, entityType: "business", entityId: businessId, summary: "Loaded sample data", metadata: { actor: ACTOR } });
}

/** Remove everything from a workspace that was filled with sample data. Refused otherwise. */
export async function clearSampleData(db: Db, businessId: string): Promise<void> {
  const [marker] = await db.select({ id: s.auditLogs.id }).from(s.auditLogs).where(and(eq(s.auditLogs.businessId, businessId), eq(s.auditLogs.action, SAMPLE_MARKER))).limit(1);
  if (!marker) throw new RepoError("There is no sample data to remove", 409);
  // Children first: invoices restrict customer deletion; matches/items cascade from invoices/payments.
  await db.delete(s.invoices).where(eq(s.invoices.businessId, businessId));
  await db.delete(s.payments).where(eq(s.payments.businessId, businessId));
  await db.delete(s.customers).where(eq(s.customers.businessId, businessId));
  await db.delete(s.agentRuns).where(eq(s.agentRuns.businessId, businessId));
  await db.delete(s.auditLogs).where(eq(s.auditLogs.businessId, businessId));
}

async function insertSeedRecords(db: Db, businessId: string, seed: ReturnType<typeof createSeedState>, shift: number): Promise<void> {
  const sh = (v: string) => shiftIso(v, shift);

  const customerIds = new Map<string, string>();
  for (const c of seed.customers) {
    const [row] = await db
      .insert(s.customers)
      .values({ businessId, name: c.name, contactName: c.contactName, email: c.email, phone: c.phone, address: c.address, notes: c.notes, createdAt: new Date(`${sh(c.createdAt)}T00:00:00Z`) })
      .returning({ id: s.customers.id });
    customerIds.set(c.id, row!.id);
  }

  const invoiceIds = new Map<string, string>();
  for (const inv of seed.invoices) {
    const totals = computeTotals(inv.items, inv.taxRateBps);
    const [row] = await db
      .insert(s.invoices)
      .values({
        businessId,
        customerId: customerIds.get(inv.customerId)!,
        number: inv.number,
        status: inv.status,
        issueDate: sh(inv.issueDate),
        dueDate: sh(inv.dueDate),
        currency: seed.business.currency,
        taxRateBps: inv.taxRateBps,
        ...totals,
        notes: inv.notes,
        createdAt: new Date(`${sh(inv.createdAt)}T00:00:00Z`),
      })
      .returning({ id: s.invoices.id });
    invoiceIds.set(inv.id, row!.id);
    await db.insert(s.invoiceItems).values(
      inv.items.map((it, i) => ({ invoiceId: row!.id, position: i, description: it.description, quantity: it.quantity, unitPriceMinor: it.unitPriceMinor, lineTotalMinor: lineTotal(it) })),
    );
  }

  const paymentIds = new Map<string, string>();
  for (const p of seed.payments) {
    const [row] = await db
      .insert(s.payments)
      .values({
        businessId,
        customerId: p.customerId ? customerIds.get(p.customerId) : null,
        invoiceId: p.invoiceId ? invoiceIds.get(p.invoiceId) : null,
        reference: p.reference,
        payerName: p.payerName,
        amountMinor: p.amountMinor,
        currency: seed.business.currency,
        method: p.method,
        status: p.status,
        source: p.source,
        receivedAt: sh(p.receivedAt),
        narration: p.narration,
      })
      .returning({ id: s.payments.id });
    paymentIds.set(p.id, row!.id);
  }

  for (const m of seed.matches) {
    await db.insert(s.reconciliationMatches).values({
      businessId,
      paymentId: paymentIds.get(m.paymentId)!,
      invoiceId: invoiceIds.get(m.invoiceId)!,
      kind: m.kind,
      score: m.score,
      reasons: m.reasons,
      status: m.decision,
      decidedAt: new Date(sh(m.decidedAt)),
    });
  }

  for (const a of seed.auditLogs) {
    await db.insert(s.auditLogs).values({
      businessId,
      action: a.action,
      entityType: a.entityType,
      entityId: a.entityId,
      summary: a.summary,
      metadata: { actor: a.actor },
      createdAt: new Date(sh(a.at)),
    });
  }
}

/** Wipe a business's data and re-insert the demo workspace. Demo deployments only. */
export async function resetToDemo(db: Db, businessId: string): Promise<string> {
  await db.delete(s.businesses).where(eq(s.businesses.id, businessId)); // cascades to everything
  return seedDemoBusiness(db);
}

/* -------------------------------------------------------------------------- */
/* Read                                                                        */
/* -------------------------------------------------------------------------- */

export async function loadWorkspace(db: Db, businessId: string): Promise<WorkspaceState> {
  const [biz] = await db.select().from(s.businesses).where(eq(s.businesses.id, businessId));
  if (!biz) throw new RepoError("Business not found", 404);

  const [customerRows, invoiceRows, itemRows, paymentRows, matchRows, auditRows, runRows] = await Promise.all([
    db.select().from(s.customers).where(eq(s.customers.businessId, businessId)).orderBy(desc(s.customers.createdAt)),
    db.select().from(s.invoices).where(and(eq(s.invoices.businessId, businessId), sql`${s.invoices.status} <> 'void'`)).orderBy(desc(s.invoices.createdAt)),
    db
      .select({ item: s.invoiceItems })
      .from(s.invoiceItems)
      .innerJoin(s.invoices, eq(s.invoiceItems.invoiceId, s.invoices.id))
      .where(eq(s.invoices.businessId, businessId))
      .orderBy(asc(s.invoiceItems.position)),
    db.select().from(s.payments).where(eq(s.payments.businessId, businessId)).orderBy(desc(s.payments.receivedAt), desc(s.payments.createdAt)),
    db.select().from(s.reconciliationMatches).where(and(eq(s.reconciliationMatches.businessId, businessId), sql`${s.reconciliationMatches.status} <> 'suggested'`)).orderBy(desc(s.reconciliationMatches.decidedAt)),
    db.select().from(s.auditLogs).where(eq(s.auditLogs.businessId, businessId)).orderBy(desc(s.auditLogs.createdAt)).limit(200),
    db.select().from(s.agentRuns).where(eq(s.agentRuns.businessId, businessId)).orderBy(desc(s.agentRuns.createdAt)).limit(50),
  ]);

  const business: Business = {
    name: biz.name,
    email: biz.email ?? "",
    currency: biz.currency,
    defaultTaxBps: biz.defaultTaxBps,
    paymentTermsDays: biz.paymentTermsDays,
  };

  const customers: Customer[] = customerRows.map((c) => ({
    id: c.id,
    name: c.name,
    contactName: c.contactName ?? "",
    email: c.email ?? "",
    phone: c.phone ?? "",
    address: c.address ?? "",
    notes: c.notes ?? "",
    createdAt: day(c.createdAt),
  }));

  const itemsByInvoice = new Map<string, Invoice["items"]>();
  for (const { item } of itemRows) {
    const list = itemsByInvoice.get(item.invoiceId) ?? [];
    list.push({ id: item.id, description: item.description, quantity: item.quantity, unitPriceMinor: item.unitPriceMinor });
    itemsByInvoice.set(item.invoiceId, list);
  }

  const invoices: Invoice[] = invoiceRows.map((i) => ({
    id: i.id,
    number: i.number,
    customerId: i.customerId,
    status: i.status === "draft" ? "draft" : "issued",
    issueDate: i.issueDate,
    dueDate: i.dueDate,
    taxRateBps: i.taxRateBps,
    items: itemsByInvoice.get(i.id) ?? [],
    notes: i.notes ?? "",
    createdAt: day(i.createdAt),
  }));

  const payments: Payment[] = paymentRows.map((p) => ({
    id: p.id,
    reference: p.reference ?? "",
    payerName: p.payerName,
    customerId: p.customerId,
    invoiceId: p.invoiceId,
    amountMinor: p.amountMinor,
    method: p.method,
    status: p.status,
    receivedAt: p.receivedAt,
    source: p.source,
    narration: p.narration ?? "",
  }));

  const matches: ReconciliationMatch[] = matchRows.map((m) => ({
    id: m.id,
    paymentId: m.paymentId,
    invoiceId: m.invoiceId,
    kind: m.kind,
    score: m.score,
    reasons: m.reasons,
    decision: m.status === "confirmed" ? "confirmed" : "rejected",
    decidedAt: m.decidedAt ? iso(m.decidedAt) : iso(m.createdAt),
    decidedBy: ACTOR,
  }));

  const auditLogs: AuditLog[] = auditRows.map((a) => ({
    id: a.id,
    at: iso(a.createdAt),
    actor: (a.metadata as { actor?: string } | null)?.actor ?? ACTOR,
    action: a.action,
    entityType: a.entityType as AuditLog["entityType"],
    entityId: a.entityId,
    summary: a.summary,
  }));

  const agentRuns: AgentRun[] = runRows.map((r) => ({
    id: r.id,
    at: iso(r.createdAt),
    question: r.question,
    intent: r.intent,
    mode: r.mode,
    answer: r.answer,
  }));

  return { business, customers, invoices, payments, matches, auditLogs, agentRuns };
}

/* -------------------------------------------------------------------------- */
/* Writes                                                                      */
/* -------------------------------------------------------------------------- */

async function audit(db: Db, businessId: string, action: string, entityType: AuditLog["entityType"], entityId: string, summary: string) {
  await db.insert(s.auditLogs).values({ businessId, action, entityType, entityId, summary, metadata: { actor: ACTOR } });
}

export async function addCustomer(db: Db, businessId: string, input: CustomerInput): Promise<string> {
  const [row] = await db.insert(s.customers).values({ businessId, ...input }).returning({ id: s.customers.id });
  await audit(db, businessId, "customer.created", "customer", row!.id, `Customer ${input.name} added`);
  return row!.id;
}

export async function addInvoice(db: Db, businessId: string, input: InvoiceInput): Promise<string> {
  const [customer] = await db.select({ id: s.customers.id, name: s.customers.name }).from(s.customers).where(and(eq(s.customers.id, input.customerId), eq(s.customers.businessId, businessId)));
  if (!customer) throw new RepoError("Customer not found", 404);

  const [biz] = await db.select({ currency: s.businesses.currency }).from(s.businesses).where(eq(s.businesses.id, businessId));
  const totals = computeTotals(input.items, input.taxRateBps);

  // Allocate the next number; the unique (business, number) index makes races safe — retry on conflict.
  let invoiceId: string | null = null;
  for (let attempt = 0; attempt < 5 && !invoiceId; attempt++) {
    const numbers = await db.select({ number: s.invoices.number }).from(s.invoices).where(eq(s.invoices.businessId, businessId));
    const number = nextInvoiceNumber(numbers.map((n) => ({ number: n.number }) as Invoice));
    try {
      const [row] = await db
        .insert(s.invoices)
        .values({ businessId, customerId: input.customerId, number, status: input.status, issueDate: input.issueDate, dueDate: input.dueDate, currency: biz?.currency ?? "USD", taxRateBps: input.taxRateBps, ...totals, notes: input.notes })
        .returning({ id: s.invoices.id, number: s.invoices.number });
      invoiceId = row!.id;
      try {
        await db.insert(s.invoiceItems).values(
          input.items.map((it, i) => ({ invoiceId: row!.id, position: i, description: it.description, quantity: it.quantity, unitPriceMinor: it.unitPriceMinor, lineTotalMinor: lineTotal(it) })),
        );
      } catch (e) {
        await db.delete(s.invoices).where(eq(s.invoices.id, row!.id)); // compensate: no orphan invoice without items
        throw e;
      }
      await audit(db, businessId, input.status === "draft" ? "invoice.created" : "invoice.sent", "invoice", row!.id, `${input.status === "draft" ? "Draft invoice" : "Invoice"} ${row!.number} created for ${customer.name}`);
    } catch (e) {
      if (invoiceId) throw e;
      if (!/unique|duplicate/i.test(String((e as Error).message) + String((e as { cause?: Error }).cause?.message))) throw e;
    }
  }
  if (!invoiceId) throw new RepoError("Could not allocate an invoice number, please retry", 409);
  return invoiceId;
}

export async function issueInvoice(db: Db, businessId: string, invoiceId: string): Promise<void> {
  const rows = await db
    .update(s.invoices)
    .set({ status: "issued", updatedAt: new Date() })
    .where(and(eq(s.invoices.id, invoiceId), eq(s.invoices.businessId, businessId), eq(s.invoices.status, "draft")))
    .returning({ number: s.invoices.number });
  if (!rows[0]) throw new RepoError("Only draft invoices can be issued", 409);
  await audit(db, businessId, "invoice.sent", "invoice", invoiceId, `${rows[0].number} issued`);
}

export async function addPayment(db: Db, businessId: string, input: PaymentInput, today: string): Promise<string> {
  let customerId = input.customerId;
  let invoiceNumber: string | undefined;

  if (input.invoiceId) {
    const state = await loadWorkspace(db, businessId);
    const view = buildInvoiceViews(state, today).find((v) => v.id === input.invoiceId);
    if (!view) throw new RepoError("Invoice not found", 404);
    if (view.status !== "issued") throw new RepoError("Payments can only be applied to issued invoices", 409);
    if (input.status === "completed" && input.amountMinor > view.balanceMinor) {
      throw new RepoError(`Payment exceeds the invoice balance of ${view.balanceMinor} minor units`, 409);
    }
    customerId = view.customerId;
    invoiceNumber = view.number;
  } else if (customerId) {
    const [c] = await db.select({ id: s.customers.id }).from(s.customers).where(and(eq(s.customers.id, customerId), eq(s.customers.businessId, businessId)));
    if (!c) throw new RepoError("Customer not found", 404);
  }

  const [row] = await db
    .insert(s.payments)
    .values({ businessId, customerId, invoiceId: input.invoiceId, reference: input.reference, payerName: input.payerName, amountMinor: input.amountMinor, method: input.method, status: input.status, source: input.source, receivedAt: input.receivedAt, narration: input.narration })
    .returning({ id: s.payments.id });
  await audit(db, businessId, "payment.recorded", "payment", row!.id, `Payment of ${(input.amountMinor / 100).toFixed(2)} from ${input.payerName} recorded${invoiceNumber ? ` against ${invoiceNumber}` : " (unmatched)"}`);
  return row!.id;
}

/** Re-derive the suggestion for a pair from FRESH data. The client only names the pair. */
async function freshSuggestion(db: Db, businessId: string, paymentId: string, invoiceId: string, today: string): Promise<MatchSuggestion> {
  const state = await loadWorkspace(db, businessId);
  const payment = state.payments.find((p) => p.id === paymentId);
  const view = buildInvoiceViews(state, today).find((v) => v.id === invoiceId);
  if (!payment || !view) throw new RepoError("Payment or invoice not found", 404);
  if (payment.invoiceId) throw new RepoError("Payment is already applied to an invoice", 409);
  if (view.status !== "issued") throw new RepoError("Invoice is not issued", 409);
  return scorePair(payment, view, state.customers) ?? manualSuggestion(payment, view);
}

export async function confirmMatch(db: Db, businessId: string, paymentId: string, invoiceId: string, today: string): Promise<void> {
  const sug = await freshSuggestion(db, businessId, paymentId, invoiceId, today);
  if (!sug.canConfirm) throw new RepoError(sug.blocker ?? "This match cannot be confirmed", 409);

  const state = await loadWorkspace(db, businessId);
  const payment = state.payments.find((p) => p.id === paymentId)!;
  const view = buildInvoiceViews(state, today).find((v) => v.id === invoiceId)!;
  if (payment.status !== "completed") throw new RepoError("Payment has not cleared", 409);
  if (view.balanceMinor < payment.amountMinor) throw new RepoError("Payment exceeds the invoice balance", 409);

  // Guarded apply: succeeds for exactly one concurrent caller.
  const applied = await db
    .update(s.payments)
    .set({ invoiceId, customerId: view.customerId, updatedAt: new Date() })
    .where(and(eq(s.payments.id, paymentId), eq(s.payments.businessId, businessId), isNull(s.payments.invoiceId)))
    .returning({ id: s.payments.id });
  if (!applied[0]) throw new RepoError("Payment was already applied by someone else", 409);

  const [m] = await db
    .insert(s.reconciliationMatches)
    .values({ businessId, paymentId, invoiceId, kind: sug.kind, score: sug.score, reasons: sug.reasons, status: "confirmed", decidedAt: new Date() })
    .onConflictDoUpdate({ target: [s.reconciliationMatches.paymentId, s.reconciliationMatches.invoiceId], set: { kind: sug.kind, score: sug.score, reasons: sug.reasons, status: "confirmed", decidedAt: new Date() } })
    .returning({ id: s.reconciliationMatches.id });
  await audit(db, businessId, "match.confirmed", "match", m!.id, `Matched ${(payment.amountMinor / 100).toFixed(2)} from ${payment.payerName} to ${view.number} (${sug.kind}, score ${sug.score})`);
}

export async function rejectMatch(db: Db, businessId: string, paymentId: string, invoiceId: string, today: string): Promise<void> {
  const sug = await freshSuggestion(db, businessId, paymentId, invoiceId, today);
  const [m] = await db
    .insert(s.reconciliationMatches)
    .values({ businessId, paymentId, invoiceId, kind: sug.kind, score: sug.score, reasons: sug.reasons, status: "rejected", decidedAt: new Date() })
    .onConflictDoUpdate({ target: [s.reconciliationMatches.paymentId, s.reconciliationMatches.invoiceId], set: { status: "rejected", decidedAt: new Date() } })
    .returning({ id: s.reconciliationMatches.id });
  const [inv] = await db.select({ number: s.invoices.number }).from(s.invoices).where(eq(s.invoices.id, invoiceId));
  await audit(db, businessId, "match.rejected", "match", m!.id, `Rejected suggested match to ${inv?.number ?? invoiceId}`);
}

export async function updateBusiness(db: Db, businessId: string, input: SettingsInput): Promise<void> {
  const [biz] = await db.select({ currency: s.businesses.currency }).from(s.businesses).where(eq(s.businesses.id, businessId));
  if (biz && biz.currency !== input.currency) {
    // Existing amounts would silently change meaning, so the currency is fixed once there are records.
    const [inv] = await db.select({ id: s.invoices.id }).from(s.invoices).where(eq(s.invoices.businessId, businessId)).limit(1);
    const [pay] = await db.select({ id: s.payments.id }).from(s.payments).where(eq(s.payments.businessId, businessId)).limit(1);
    if (inv || pay) throw new RepoError("The currency can't be changed once you have invoices or payments.", 409);
  }
  await db.update(s.businesses).set({ name: input.name, email: input.email, currency: input.currency, defaultTaxBps: input.defaultTaxBps, paymentTermsDays: input.paymentTermsDays, updatedAt: new Date() }).where(eq(s.businesses.id, businessId));
  await audit(db, businessId, "settings.updated", "settings", businessId, "Business settings updated");
}

export async function logAgentRun(db: Db, businessId: string, run: { question: string; intent: string; mode: "demo" | "gemini"; answer: string }): Promise<void> {
  await db.insert(s.agentRuns).values({ businessId, question: run.question, intent: run.intent, mode: run.mode, answer: run.answer });
}

/* -------------------------------------------------------------------------- */
/* Per-user workspaces (Clerk)                                                 */
/* -------------------------------------------------------------------------- */

/**
 * The business owned by a Clerk user, created empty on first sign-in.
 * `users.clerk_user_id` is unique, so two simultaneous first requests cannot both win:
 * the loser deletes its orphan business and reads the winner's row.
 */
export async function ensureBusinessForUser(
  db: Db,
  user: { clerkUserId: string; profile: () => Promise<{ email: string | null; name: string | null }> },
): Promise<string> {
  const find = async () => {
    const [row] = await db.select({ businessId: s.users.businessId }).from(s.users).where(eq(s.users.clerkUserId, user.clerkUserId));
    return row?.businessId ?? null;
  };
  const existing = await find();
  if (existing) return existing;

  const { email, name } = await user.profile();
  const [biz] = await db
    .insert(s.businesses)
    .values({ name: name ? `${name}'s business` : "My Business", email, currency: "USD", defaultTaxBps: 0, paymentTermsDays: 14 })
    .returning({ id: s.businesses.id });
  try {
    await db.insert(s.users).values({
      businessId: biz!.id,
      clerkUserId: user.clerkUserId,
      email: email ?? `${user.clerkUserId}@users.invalid`,
      name,
      role: "owner",
    });
    return biz!.id;
  } catch (e) {
    await db.delete(s.businesses).where(eq(s.businesses.id, biz!.id));
    const winner = await find();
    if (winner) return winner;
    throw e;
  }
}
