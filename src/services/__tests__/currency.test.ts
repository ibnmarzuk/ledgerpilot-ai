import { test } from "node:test";
import assert from "node:assert/strict";
import { CURRENCIES } from "@/lib/currencies";
import { formatMoney, parseMoneyToMinor, setActiveCurrency } from "@/lib/money";

test("every listed currency has two decimals, so integer cents are exact", () => {
  for (const c of CURRENCIES) {
    const digits = new Intl.NumberFormat("en-US", { style: "currency", currency: c.code }).resolvedOptions().maximumFractionDigits;
    assert.equal(digits, 2, c.code);
  }
});

test("naira, euro and pound format with their own symbol and the right amount", () => {
  assert.match(formatMoney(123_456, { currency: "NGN" }), /₦\s?1,234\.56/);
  assert.match(formatMoney(123_456, { currency: "EUR" }), /€\s?1,234\.56/);
  assert.match(formatMoney(123_456, { currency: "GBP" }), /£\s?1,234\.56/);
});

test("the active currency is the default, and an explicit one wins", () => {
  setActiveCurrency("NGN");
  assert.match(formatMoney(1000), /₦/);
  assert.match(formatMoney(1000, { currency: "USD" }), /\$/);
  setActiveCurrency("USD");
});

test("amounts may be typed with any currency symbol", () => {
  assert.equal(parseMoneyToMinor("₦1,250.50"), 125_050);
  assert.equal(parseMoneyToMinor("€10"), 1000);
  assert.equal(parseMoneyToMinor("-5"), null);
});
