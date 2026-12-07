import { test, before } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { eq } from "drizzle-orm";
import * as schema from "@/db/schema";
import * as repo from "@/server/repo";
import { buildInvoiceViews } from "@/services/finance";
import { reconcile } from "@/services/reconciliation";
import { DEMO_TODAY } from "@/lib/dates";
import { createSeedState } from "@/features/demo/seed";

let db: repo.Db;
let bizId: string;

before(async () => {
  const client = new PGlite();
  const d = drizzle(client, { schema });
  await migrate(d, { migrationsFolder: path.join(process.cwd(), "drizzle") });
  db = d as unknown as repo.Db;
  bizId = await repo.ensureBusiness(db, { seedDemo: true });
});

test("seeded workspace loads with consistent integer totals", async () => {
  const state = await repo.loadWorkspace(db, bizId);
  assert.equal(state.customers.length, 8);
  assert.equal(state.invoices.length, 16);
  assert.ok(state.payments.length >= 13);
  const views = buildInvoiceViews(state, DEMO_TODAY);
  for (const v of views) assert.ok(Number.isInteger(v.totals.totalMinor) && v.balanceMinor >= 0);
});

test("ensureBusiness is idempotent", async () => {
  assert.equal(await repo.ensureBusiness(db, { seedDemo: true }), bizId);
});

test("addCustomer + addInvoice allocate sequential numbers and recompute totals", async () => {
  const customerId = await repo.addCustomer(db, bizId, { name: "Test Co", contactName: "", email: "", phone: "", address: "", notes: "" });
  const before = await repo.loadWorkspace(db, bizId);
  const id = await repo.addInvoice(db, bizId, {
    customerId,
    status: "issued",
    issueDate: "2026-12-01",
    dueDate: "2026-12-15",
    taxRateBps: 1000,
    notes: "",
    items: [{ description: "Work", quantity: 3, unitPriceMinor: 3333 }],
  });
  const after = await repo.loadWorkspace(db, bizId);
  assert.equal(after.invoices.length, before.invoices.length + 1);
  const view = buildInvoiceViews(after, DEMO_TODAY).find((v) => v.id === id)!;
  assert.equal(view.totals.subtotalMinor, 9999);
  assert.equal(view.totals.taxMinor, 1000); // 999.9 -> half-up 1000
  assert.equal(view.totals.totalMinor, 10999);
  const nums = after.invoices.map((i) => i.number);
  assert.equal(new Set(nums).size, nums.length);
});

test("addInvoice rejects an unknown customer", async () => {
  await assert.rejects(
    repo.addInvoice(db, bizId, { customerId: "00000000-0000-0000-0000-000000000000", status: "draft", issueDate: "2026-12-01", dueDate: "2026-12-15", taxRateBps: 0, notes: "", items: [{ description: "a", quantity: 1, unitPriceMinor: 100 }] }),
    (e: unknown) => e instanceof repo.RepoError && e.status === 404,
  );
});

test("overpayment against an invoice is rejected server-side", async () => {
  const state = await repo.loadWorkspace(db, bizId);
  const open = buildInvoiceViews(state, DEMO_TODAY).find((v) => v.status === "issued" && v.balanceMinor > 0)!;
  await assert.rejects(
    repo.addPayment(db, bizId, { invoiceId: open.id, customerId: open.customerId, payerName: "X", reference: "", amountMinor: open.balanceMinor + 1, method: "bank_transfer", status: "completed", source: "manual", receivedAt: "2026-12-05", narration: "" }, DEMO_TODAY),
    (e: unknown) => e instanceof repo.RepoError && e.status === 409,
  );
});

test("confirming an exact match applies the payment once and a repeat is refused", async () => {
  const state = await repo.loadWorkspace(db, bizId);
  const recon = reconcile(state.payments, buildInvoiceViews(state, DEMO_TODAY), state.customers, state.matches);
  const exact = recon.suggestions.find((s) => s.kind === "exact" && s.canConfirm);
  assert.ok(exact, "seed should contain an exact suggestion");
  await repo.confirmMatch(db, bizId, exact.paymentId, exact.invoiceId, DEMO_TODAY);
  const after = await repo.loadWorkspace(db, bizId);
  assert.equal(after.payments.find((p) => p.id === exact.paymentId)!.invoiceId, exact.invoiceId);
  assert.ok(after.matches.some((m) => m.paymentId === exact.paymentId && m.decision === "confirmed"));
  assert.ok(after.auditLogs.some((a) => a.action === "match.confirmed"));
  await assert.rejects(repo.confirmMatch(db, bizId, exact.paymentId, exact.invoiceId, DEMO_TODAY), (e: unknown) => e instanceof repo.RepoError && e.status === 409);
});

test("rejected suggestions are stored and do not resurface", async () => {
  const state = await repo.loadWorkspace(db, bizId);
  const recon = reconcile(state.payments, buildInvoiceViews(state, DEMO_TODAY), state.customers, state.matches);
  const sug = recon.suggestions[0];
  assert.ok(sug);
  await repo.rejectMatch(db, bizId, sug.paymentId, sug.invoiceId, DEMO_TODAY);
  const after = await repo.loadWorkspace(db, bizId);
  const recon2 = reconcile(after.payments, buildInvoiceViews(after, DEMO_TODAY), after.customers, after.matches);
  assert.ok(!recon2.suggestions.some((s) => s.paymentId === sug.paymentId && s.invoiceId === sug.invoiceId));
});

test("issueInvoice only works on drafts", async () => {
  const state = await repo.loadWorkspace(db, bizId);
  const issued = state.invoices.find((i) => i.status === "issued")!;
  await assert.rejects(repo.issueInvoice(db, bizId, issued.id), (e: unknown) => e instanceof repo.RepoError && e.status === 409);
});

test("settings update and agent run log persist", async () => {
  await repo.updateBusiness(db, bizId, { name: "Renamed Studio", email: "a@b.co", defaultTaxBps: 800, paymentTermsDays: 30, currency: "USD" });
  await repo.logAgentRun(db, bizId, { question: "q?", intent: "overview", mode: "demo", answer: "a" });
  const s = await repo.loadWorkspace(db, bizId);
  assert.equal(s.business.name, "Renamed Studio");
  assert.equal(s.business.defaultTaxBps, 800);
  assert.equal(s.agentRuns[0]!.question, "q?");
});

test("resetToDemo restores the seed", async () => {
  const id = await repo.resetToDemo(db, bizId);
  const s = await repo.loadWorkspace(db, id);
  assert.equal(s.business.name, "Kestrel Creative Studio");
  assert.equal(s.invoices.length, 16);
  bizId = id;
});

test("per-user workspaces are isolated, idempotent, and start empty", async () => {
  const profile = (email: string) => async () => ({ email, name: "Ada Lovelace" });
  const a = await repo.ensureBusinessForUser(db, { clerkUserId: "user_A", profile: profile("a@x.test") });
  const a2 = await repo.ensureBusinessForUser(db, { clerkUserId: "user_A", profile: async () => { throw new Error("profile must not be re-fetched"); } });
  const b = await repo.ensureBusinessForUser(db, { clerkUserId: "user_B", profile: profile("b@x.test") });
  assert.equal(a, a2);
  assert.notEqual(a, b);

  const stateA = await repo.loadWorkspace(db, a);
  assert.equal(stateA.business.name, "Ada Lovelace's business");
  assert.equal(stateA.customers.length, 0);
  assert.equal(stateA.invoices.length, 0);

  // A's writes are invisible to B and to the demo business.
  const cid = await repo.addCustomer(db, a, { name: "A's client", contactName: "", email: "", phone: "", address: "", notes: "" });
  assert.equal((await repo.loadWorkspace(db, b)).customers.length, 0);
  assert.ok(!(await repo.loadWorkspace(db, bizId)).customers.some((c) => c.id === cid));

  // B cannot invoice A's customer (ownership is checked on the server).
  await assert.rejects(
    repo.addInvoice(db, b, { customerId: cid, status: "draft", issueDate: "2026-12-01", dueDate: "2026-12-15", taxRateBps: 0, notes: "", items: [{ description: "x", quantity: 1, unitPriceMinor: 100 }] }),
    (e: unknown) => e instanceof repo.RepoError && e.status === 404,
  );
});

test("simultaneous first sign-ins create exactly one business", async () => {
  const profile = async () => ({ email: "race@x.test", name: null });
  const ids = await Promise.all([1, 2, 3].map(() => repo.ensureBusinessForUser(db, { clerkUserId: "user_RACE", profile })));
  assert.equal(new Set(ids).size, 1);
});

test("sample data loads only into an empty workspace, is dated relative to today, and can be removed", async () => {
  const id = await repo.ensureBusinessForUser(db, { clerkUserId: "user_SAMPLE", profile: async () => ({ email: null, name: "Sam" }) });
  await assert.rejects(repo.clearSampleData(db, id), (e: unknown) => e instanceof repo.RepoError && e.status === 409);

  await repo.loadSampleData(db, id, "2027-03-01");
  const s = await repo.loadWorkspace(db, id);
  assert.equal(s.business.name, "Sam's business"); // the user's business is not renamed
  assert.equal(s.customers.length, 8);
  assert.equal(s.invoices.length, 16);
  const shiftDays = (Date.parse("2027-03-01") - Date.parse(DEMO_TODAY)) / 86_400_000;
  assert.ok(shiftDays > 0);
  const seedIssue = createSeedState().invoices.map((i) => i.issueDate).sort();
  const gotIssue = s.invoices.map((i) => i.issueDate).sort();
  assert.equal(Date.parse(gotIssue.at(-1)!) - Date.parse(seedIssue.at(-1)!), shiftDays * 86_400_000, "dates move with today");
  for (const v of buildInvoiceViews(s, "2027-03-01")) assert.ok(Number.isInteger(v.totals.totalMinor));
  assert.ok(s.auditLogs.some((a) => a.action === repo.SAMPLE_MARKER));

  await assert.rejects(repo.loadSampleData(db, id, "2027-03-01"), (e: unknown) => e instanceof repo.RepoError && e.status === 409);

  // another account is untouched
  const other = await repo.ensureBusinessForUser(db, { clerkUserId: "user_SAMPLE2", profile: async () => ({ email: null, name: null }) });
  assert.equal((await repo.loadWorkspace(db, other)).customers.length, 0);

  await repo.clearSampleData(db, id);
  const after = await repo.loadWorkspace(db, id);
  assert.equal(after.customers.length + after.invoices.length + after.payments.length, 0);
  await repo.loadSampleData(db, id, "2027-03-01"); // can be loaded again after clearing
});

test("a workspace with real records refuses sample data", async () => {
  const id = await repo.ensureBusinessForUser(db, { clerkUserId: "user_REAL", profile: async () => ({ email: null, name: "Real" }) });
  await repo.addCustomer(db, id, { name: "Actual client", contactName: "", email: "", phone: "", address: "", notes: "" });
  await assert.rejects(repo.loadSampleData(db, id, "2027-03-01"), (e: unknown) => e instanceof repo.RepoError && e.status === 409);
  await assert.rejects(repo.clearSampleData(db, id), (e: unknown) => e instanceof repo.RepoError && e.status === 409);
  assert.equal((await repo.loadWorkspace(db, id)).customers.length, 1);
});

test("currency can be chosen on an empty workspace, is locked once records exist, and sample data follows it", async () => {
  const profile = (email: string) => async () => ({ email, name: "Ngozi" });
  const id = await repo.ensureBusinessForUser(db, { clerkUserId: "user_cur", profile: profile("cur@x.test") });
  const base = { name: "Lagos Traders", email: "a@b.co", defaultTaxBps: 750, paymentTermsDays: 14 };
  await repo.updateBusiness(db, id, { ...base, currency: "NGN" });
  assert.equal((await repo.loadWorkspace(db, id)).business.currency, "NGN");

  await repo.loadSampleData(db, id, DEMO_TODAY);
  const invs = await db.select({ c: schema.invoices.currency }).from(schema.invoices).where(eq(schema.invoices.businessId, id));
  const pays = await db.select({ c: schema.payments.currency }).from(schema.payments).where(eq(schema.payments.businessId, id));
  assert.ok(invs.length > 0 && invs.every((r) => r.c === "NGN"));
  assert.ok(pays.length > 0 && pays.every((r) => r.c === "NGN"));

  await assert.rejects(
    repo.updateBusiness(db, id, { ...base, currency: "EUR" }),
    (e: unknown) => e instanceof repo.RepoError && e.status === 409,
  );
  // Saving other fields with the unchanged currency still works.
  await repo.updateBusiness(db, id, { ...base, name: "Lagos Traders Ltd", currency: "NGN" });
});
