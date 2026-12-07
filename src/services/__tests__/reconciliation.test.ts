import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createSeedState } from "../../features/demo/seed";
import { DEMO_TODAY } from "../../lib/dates";
import { buildInvoiceViews } from "../finance";
import { findInvoiceReference, nameSimilarity, reconcile } from "../reconciliation";
import { answerQuestion, detectIntent } from "../agent";

const state = createSeedState();
const views = buildInvoiceViews(state, DEMO_TODAY);
const result = reconcile(state.payments, views, state.customers, state.matches);
const forPayment = (id: string) => result.suggestions.find((s) => s.paymentId === id);
const numberOf = (invoiceId: string) => views.find((v) => v.id === invoiceId)!.number;

describe("name & reference helpers", () => {
  it("extracts invoice references in several formats", () => {
    assert.deepEqual(findInvoiceReference("pay inv 1010 thanks"), ["INV-1010"]);
    assert.deepEqual(findInvoiceReference("INV#1011 / INV-1012"), ["INV-1011", "INV-1012"]);
    assert.deepEqual(findInvoiceReference("Transfer 4471"), []);
  });
  it("matches payer names despite case, punctuation and suffixes", () => {
    assert.equal(nameSimilarity("HARBOR PINE CAFE", "Harbor & Pine Cafe"), 1);
    assert.equal(nameSimilarity("Lumen Arch", "Lumen Architects"), 1);
    assert.equal(nameSimilarity("J. Smith", "Northwind Logistics Ltd"), 0);
  });
});

describe("reconciliation engine (seeded demo)", () => {
  it("flags reference + amount + customer agreement as an exact match", () => {
    const s = forPayment("pay_008")!;
    assert.equal(s.kind, "exact");
    assert.equal(numberOf(s.invoiceId), "INV-1010");
    assert.equal(s.score, 100);
    assert.equal(s.canConfirm, true);
  });
  it("suggests a possible match from amount + customer name when no reference exists", () => {
    const s = forPayment("pay_009")!;
    assert.equal(s.kind, "possible");
    assert.equal(numberOf(s.invoiceId), "INV-1011");
    assert.ok(s.score >= 40 && s.score < 80);
  });
  it("detects partial payments", () => {
    const s = forPayment("pay_010")!;
    assert.equal(s.kind, "partial");
    assert.equal(numberOf(s.invoiceId), "INV-1012");
    assert.equal(s.differenceMinor, 250000 - 600000);
  });
  it("matches a balancing payment to a partly-paid invoice", () => {
    const s = forPayment("pay_012")!;
    assert.equal(numberOf(s.invoiceId), "INV-1006");
    assert.equal(s.differenceMinor, 0);
  });
  it("leaves unidentifiable payments unmatched instead of guessing", () => {
    assert.ok(result.unmatched.some((p) => p.id === "pay_011"));
    assert.equal(forPayment("pay_011"), undefined);
  });
  it("never suggests for payments already applied, and every suggestion explains itself", () => {
    for (const s of result.suggestions) {
      assert.ok(state.payments.find((p) => p.id === s.paymentId)!.invoiceId === null);
      assert.ok(s.reasons.length > 0);
    }
  });
  it("blocks confirmation of overpayments", () => {
    const over = { ...state.payments.find((p) => p.id === "pay_008")!, id: "pay_over", amountMinor: 500000 };
    const r = reconcile([over], views, state.customers, []);
    const s = r.suggestions[0]!;
    assert.equal(s.canConfirm, false);
    assert.ok(s.blocker);
  });
  it("does not resurface rejected suggestions", () => {
    const rejected = [{ id: "m", paymentId: "pay_008", invoiceId: "inv_inv1010", kind: "exact" as const, score: 100, reasons: [], decision: "rejected" as const, decidedAt: "", decidedBy: "t" }];
    const r = reconcile(state.payments, views, state.customers, rejected);
    assert.notEqual(r.suggestions.find((s) => s.paymentId === "pay_008")?.invoiceId, "inv_inv1010");
  });
});

describe("finance agent (grounded answers)", () => {
  const ctx = { state, views, recon: result, today: DEMO_TODAY };
  it("routes the suggested questions to the right intents", () => {
    assert.equal(detectIntent("Which customers have overdue invoices?"), "overdue");
    assert.equal(detectIntent("How much revenue did I receive this month?"), "revenue");
    assert.equal(detectIntent("Which payments remain unmatched?"), "unmatched");
    assert.equal(detectIntent("Which invoices are partially paid?"), "partial");
    assert.equal(detectIntent("What needs my attention today?"), "attention");
  });
  it("only reports figures that exist in the data", () => {
    const a = answerQuestion("Which customers have overdue invoices?", ctx);
    const names = a.rows.map((r) => r.label);
    assert.ok(names.includes("Solstice Travel Co."));
    assert.ok(!names.includes("Northwind Logistics Ltd"));
  });
  it("proposes — never performs — consequential actions", () => {
    const a = answerQuestion("What needs my attention today?", ctx);
    assert.equal(a.action?.kind, "confirm_exact_matches");
    // answering must not have changed any payment
    assert.equal(state.payments.find((p) => p.id === "pay_008")!.invoiceId, null);
  });
  it("admits when it cannot answer", () => {
    assert.equal(answerQuestion("what's the weather", ctx).intent, "unknown");
  });
});
