import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { applyBps, formatBps, minorToInput, parseMoneyToMinor } from "../../lib/money";
import { createSeedState } from "../../features/demo/seed";
import { DEMO_TODAY } from "../../lib/dates";
import { buildInvoiceViews, computeTotals, nextInvoiceNumber, summarize } from "../finance";

describe("money", () => {
  it("parses decimals into integer minor units without float error", () => {
    assert.equal(parseMoneyToMinor("1250.50"), 125050);
    assert.equal(parseMoneyToMinor("1,250.5"), 125050);
    assert.equal(parseMoneyToMinor("0.29"), 29); // 0.29*100 === 28.999… in floating point
    assert.equal(parseMoneyToMinor("19.99"), 1999);
    assert.equal(parseMoneyToMinor("100"), 10000);
  });
  it("rejects invalid input", () => {
    for (const bad of ["", "abc", "-5", "1.234", "1..2", "12.3.4"]) assert.equal(parseMoneyToMinor(bad), null, bad);
  });
  it("round-trips through minorToInput", () => {
    assert.equal(minorToInput(125050), "1250.50");
    assert.equal(minorToInput(5), "0.05");
  });
  it("applies basis points with half-up rounding", () => {
    assert.equal(applyBps(1_250_000, 750), 93_750);
    assert.equal(applyBps(333, 750), 25); // 24.975 -> 25
    assert.equal(formatBps(750), "7.5%");
    assert.equal(formatBps(1000), "10%");
  });
});

describe("invoice totals", () => {
  it("computes subtotal, tax and total in integer cents", () => {
    const t = computeTotals([{ quantity: 2, unitPriceMinor: 60000 }, { quantity: 1, unitPriceMinor: 320000 }], 750);
    assert.deepEqual(t, { subtotalMinor: 440000, taxMinor: 33000, totalMinor: 473000 });
  });
  it("numbers invoices sequentially", () => {
    assert.equal(nextInvoiceNumber(createSeedState().invoices), "INV-1017");
  });
});

describe("seeded workspace", () => {
  const state = createSeedState();
  const views = buildInvoiceViews(state, DEMO_TODAY);
  const byNumber = (n: string) => views.find((v) => v.number === n)!;

  it("derives invoice status from payments and due dates", () => {
    assert.equal(byNumber("INV-1001").displayStatus, "paid");
    assert.equal(byNumber("INV-1006").displayStatus, "overdue"); // partly paid but past due
    assert.equal(byNumber("INV-1006").balanceMinor, 440000);
    assert.equal(byNumber("INV-1013").displayStatus, "pending");
    assert.equal(byNumber("INV-1015").displayStatus, "draft");
  });
  it("does not count pending payments against balances", () => {
    assert.equal(byNumber("INV-1016").paidMinor, 0);
    assert.equal(byNumber("INV-1016").balanceMinor, 280000);
  });
  it("summarises receivables consistently", () => {
    const s = summarize(state, DEMO_TODAY);
    const open = views.filter((v) => v.status === "issued" && v.balanceMinor > 0);
    assert.equal(s.outstandingMinor, open.reduce((a, v) => a + v.balanceMinor, 0));
    assert.equal(s.overdueCount, open.filter((v) => v.displayStatus === "overdue").length);
    assert.equal(s.unmatchedCount, 5);
  });
});
