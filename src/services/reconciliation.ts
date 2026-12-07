import { formatMoney } from "@/lib/money";
import type {
  InvoiceView,
  MatchKind,
  MatchSignal,
  MatchSuggestion,
  Payment,
  ReconciliationMatch,
  Customer,
} from "@/types";

/**
 * Deterministic reconciliation engine.
 *
 * Every suggestion is produced by explicit, auditable rules. AI is NEVER used to
 * decide or confirm a match — it may only help *extract* fields from a receipt
 * (before this engine runs) or *phrase* an explanation afterwards.
 *
 * Scoring (max 100):
 *   reference  +50  invoice number found in the payment reference / narration
 *   amount     +30  payment equals the open balance exactly
 *              +15  payment equals the original invoice total (balance differs)
 *   customer   +20  payment is linked to the invoice's customer, or payer name
 *                   is a strong match for the customer name
 *              +10  payer name partially overlaps the customer name
 *   partial    +10  payment is smaller than the balance AND another signal exists
 *   date       -20  payment dated before the invoice was issued
 *
 * Classification:
 *   partial   payment < balance
 *   exact     payment == balance AND score >= 80
 *   possible  everything else with score >= 30
 */

export const MIN_SUGGESTION_SCORE = 30;
export const EXACT_SCORE = 80;

const NOISE_WORDS = new Set([
  "ltd", "limited", "llc", "inc", "co", "company", "corp", "corporation", "group", "the", "and", "plc", "partners", "studio", "services",
]);

export function normalizeName(input: string): string[] {
  return input
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((t) => t && !NOISE_WORDS.has(t));
}

/** Tokens match if equal or if one is a prefix (>=3 chars) of the other ("Trvl" ≈ "Travel" is NOT prefix; "Arch" ≈ "Architects" is). */
function tokenMatches(a: string, b: string): boolean {
  if (a === b) return true;
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  return short.length >= 3 && long.startsWith(short);
}

/** Share of the customer's name tokens found in the payer string (0-1). */
export function nameSimilarity(payer: string, customerName: string): number {
  const p = normalizeName(payer);
  const c = normalizeName(customerName);
  if (!p.length || !c.length) return 0;
  const hits = c.filter((ct) => p.some((pt) => tokenMatches(pt, ct))).length;
  return hits / c.length;
}

export function findInvoiceReference(text: string): string[] {
  const matches = text.toUpperCase().match(/INV[-\s#_]?\d{3,}/g) ?? [];
  return matches.map((m) => `INV-${m.replace(/\D/g, "")}`);
}

export function scorePair(
  payment: Payment,
  invoice: InvoiceView,
  customers: Customer[],
): MatchSuggestion | null {
  const signals: MatchSignal[] = [];
  const add = (s: MatchSignal) => signals.push(s);

  // Reference
  const refs = findInvoiceReference(`${payment.reference} ${payment.narration}`);
  const refHit = refs.includes(invoice.number);
  if (refHit) {
    add({ key: "reference", points: 50, positive: true, label: `Invoice reference ${invoice.number} appears in the payment reference` });
  }

  // Customer
  const customer = customers.find((c) => c.id === invoice.customerId);
  const sameCustomerId = payment.customerId !== null && payment.customerId === invoice.customerId;
  const similarity = customer ? nameSimilarity(payment.payerName, customer.name) : 0;
  let customerStrong = false;
  if (sameCustomerId) {
    customerStrong = true;
    add({ key: "customer", points: 20, positive: true, label: `Payment is already linked to ${invoice.customerName}` });
  } else if (similarity >= 0.99) {
    customerStrong = true;
    add({ key: "customer", points: 20, positive: true, label: `Payer “${payment.payerName}” matches customer “${invoice.customerName}”` });
  } else if (similarity >= 0.5) {
    add({ key: "customer", points: 10, positive: true, label: `Payer “${payment.payerName}” partially matches customer “${invoice.customerName}”` });
  }

  // Amount
  const diff = payment.amountMinor - invoice.balanceMinor;
  let amountSignal = false;
  if (diff === 0) {
    amountSignal = true;
    add({ key: "amount", points: 30, positive: true, label: `Amount ${formatMoney(payment.amountMinor)} equals the outstanding balance exactly` });
  } else if (payment.amountMinor === invoice.totals.totalMinor) {
    amountSignal = true;
    add({ key: "amount", points: 15, positive: true, label: `Amount equals the original invoice total (${formatMoney(invoice.totals.totalMinor)}), but a balance of ${formatMoney(invoice.balanceMinor)} remains` });
  }

  // Partial
  const hasOtherSignal = refHit || customerStrong || similarity >= 0.5;
  if (diff < 0 && payment.amountMinor > 0 && hasOtherSignal) {
    add({ key: "partial", points: 10, positive: true, label: `Amount is ${formatMoney(-diff)} below the ${formatMoney(invoice.balanceMinor)} balance — treated as a partial payment` });
  }

  // Date sanity
  if (payment.receivedAt < invoice.issueDate) {
    add({ key: "date", points: -20, positive: false, label: "Payment is dated before the invoice was issued" });
  }

  const score = Math.max(0, Math.min(100, signals.reduce((s, x) => s + x.points, 0)));
  const hasAnchor = refHit || customerStrong || amountSignal;
  if (score < MIN_SUGGESTION_SCORE || !hasAnchor) return null;

  let kind: MatchKind;
  if (diff < 0) kind = "partial";
  else if (diff === 0 && score >= EXACT_SCORE) kind = "exact";
  else kind = "possible";

  const overpay = diff > 0;
  const reasons = signals.filter((s) => s.positive).map((s) => s.label);
  if (overpay) {
    reasons.push(`Payment exceeds the balance by ${formatMoney(diff)} — resolve manually before matching`);
  }

  return {
    paymentId: payment.id,
    invoiceId: invoice.id,
    kind,
    score,
    signals,
    reasons,
    differenceMinor: diff,
    canConfirm: !overpay && payment.status === "completed",
    blocker: overpay
      ? `Payment is ${formatMoney(diff)} more than the open balance. Adjust the invoice or record the excess separately.`
      : payment.status !== "completed"
        ? "Payment has not cleared yet."
        : undefined,
  };
}

/**
 * A match the USER chose by hand (for payments the engine could not place).
 * It still passes through the same guard-rails: it must be confirmed in a dialog,
 * the payment must be completed and must not exceed the invoice balance.
 */
export function manualSuggestion(payment: Payment, invoice: InvoiceView): MatchSuggestion {
  const diff = payment.amountMinor - invoice.balanceMinor;
  const overpay = diff > 0;
  return {
    paymentId: payment.id,
    invoiceId: invoice.id,
    kind: diff < 0 ? "partial" : "possible",
    score: 0,
    signals: [],
    reasons: [
      `Linked manually by the user to ${invoice.number}`,
      diff === 0
        ? "Amount equals the outstanding balance"
        : diff < 0
          ? `Amount is ${formatMoney(-diff)} below the balance — recorded as a partial payment`
          : `Payment exceeds the balance by ${formatMoney(diff)}`,
    ],
    differenceMinor: diff,
    canConfirm: !overpay && payment.status === "completed",
    blocker: overpay
      ? `Payment is ${formatMoney(diff)} more than the open balance.`
      : payment.status !== "completed"
        ? "Payment has not cleared yet."
        : undefined,
  };
}

function wasDecided(matches: ReconciliationMatch[], paymentId: string, invoiceId: string) {
  return matches.some((m) => m.paymentId === paymentId && m.invoiceId === invoiceId);
}

export interface ReconciliationResult {
  /** Best suggestion per unmatched payment. */
  suggestions: MatchSuggestion[];
  /** Other candidate invoices per payment, lower-ranked. */
  alternatives: Record<string, MatchSuggestion[]>;
  /** Unmatched payments with no viable suggestion. */
  unmatched: Payment[];
}

export function reconcile(
  payments: Payment[],
  invoices: InvoiceView[],
  customers: Customer[],
  decisions: ReconciliationMatch[],
): ReconciliationResult {
  const open = invoices.filter((i) => i.status === "issued" && i.balanceMinor > 0);
  const candidates = payments.filter((p) => !p.invoiceId && p.status !== "failed");

  const suggestions: MatchSuggestion[] = [];
  const alternatives: Record<string, MatchSuggestion[]> = {};
  const unmatched: Payment[] = [];

  for (const payment of candidates) {
    const scored = open
      .filter((inv) => !wasDecided(decisions, payment.id, inv.id))
      .map((inv) => scorePair(payment, inv, customers))
      .filter((s): s is MatchSuggestion => s !== null)
      .sort((a, b) => b.score - a.score || Math.abs(a.differenceMinor) - Math.abs(b.differenceMinor));

    if (scored.length === 0) {
      unmatched.push(payment);
      continue;
    }
    suggestions.push(scored[0]!);
    alternatives[payment.id] = scored.slice(1, 4);
  }

  suggestions.sort((a, b) => b.score - a.score);
  return { suggestions, alternatives, unmatched };
}

export const KIND_LABEL: Record<MatchKind, string> = {
  exact: "Exact match",
  possible: "Possible match",
  partial: "Partial payment",
};
