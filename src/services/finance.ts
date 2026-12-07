import { addDays, daysBetween, lastMonthKeys, monthKey, monthLabel } from "@/lib/dates";
import { applyBps } from "@/lib/money";
import type {
  Customer,
  Invoice,
  InvoiceItem,
  InvoiceTotals,
  InvoiceView,
  DisplayInvoiceStatus,
  Payment,
  WorkspaceState,
} from "@/types";

/* -------------------------------------------------------------------------- */
/* Invoice maths — pure, deterministic, integer minor units                     */
/* -------------------------------------------------------------------------- */

export function lineTotal(item: Pick<InvoiceItem, "quantity" | "unitPriceMinor">): number {
  return item.quantity * item.unitPriceMinor;
}

export function computeTotals(
  items: Pick<InvoiceItem, "quantity" | "unitPriceMinor">[],
  taxRateBps: number,
): InvoiceTotals {
  const subtotalMinor = items.reduce((sum, i) => sum + lineTotal(i), 0);
  const taxMinor = applyBps(subtotalMinor, taxRateBps);
  return { subtotalMinor, taxMinor, totalMinor: subtotalMinor + taxMinor };
}

/** Only completed payments applied to an invoice reduce its balance. */
export function paidAgainst(invoiceId: string, payments: Payment[]): number {
  return payments
    .filter((p) => p.invoiceId === invoiceId && p.status === "completed")
    .reduce((sum, p) => sum + p.amountMinor, 0);
}

export function deriveStatus(
  invoice: Pick<Invoice, "status" | "dueDate">,
  totalMinor: number,
  paidMinor: number,
  today: string,
): DisplayInvoiceStatus {
  if (invoice.status === "draft") return "draft";
  if (paidMinor >= totalMinor && totalMinor > 0) return "paid";
  if (invoice.dueDate < today) return "overdue";
  if (paidMinor > 0) return "partially_paid";
  return "pending";
}

export function buildInvoiceView(
  invoice: Invoice,
  customers: Customer[],
  payments: Payment[],
  today: string,
): InvoiceView {
  const totals = computeTotals(invoice.items, invoice.taxRateBps);
  const paidMinor = paidAgainst(invoice.id, payments);
  const displayStatus = deriveStatus(invoice, totals.totalMinor, paidMinor, today);
  const balanceMinor = invoice.status === "draft" ? totals.totalMinor : Math.max(totals.totalMinor - paidMinor, 0);
  return {
    ...invoice,
    customerName: customers.find((c) => c.id === invoice.customerId)?.name ?? "Unknown customer",
    totals,
    paidMinor,
    balanceMinor,
    displayStatus,
    daysOverdue: displayStatus === "overdue" ? daysBetween(invoice.dueDate, today) : 0,
  };
}

export function buildInvoiceViews(state: WorkspaceState, today: string): InvoiceView[] {
  return state.invoices
    .map((inv) => buildInvoiceView(inv, state.customers, state.payments, today))
    .sort((a, b) => (a.issueDate === b.issueDate ? b.number.localeCompare(a.number) : b.issueDate.localeCompare(a.issueDate)));
}

/** Invoices that are issued and still have a balance to collect. */
export function openInvoices(views: InvoiceView[]): InvoiceView[] {
  return views.filter((v) => v.status === "issued" && v.balanceMinor > 0);
}

export function nextInvoiceNumber(invoices: Invoice[]): string {
  const max = invoices.reduce((m, i) => {
    const n = Number(i.number.replace(/\D/g, ""));
    return Number.isFinite(n) && n > m ? n : m;
  }, 1000);
  return `INV-${max + 1}`;
}

export function defaultDueDate(issueDate: string, termsDays: number): string {
  return addDays(issueDate, termsDays);
}

/* -------------------------------------------------------------------------- */
/* Aggregates                                                                  */
/* -------------------------------------------------------------------------- */

export interface FinanceSummary {
  billedMinor: number; // total value of issued invoices
  collectedMinor: number; // all completed payments (cash in)
  collectedThisMonthMinor: number;
  outstandingMinor: number;
  outstandingCount: number;
  overdueMinor: number;
  overdueCount: number;
  partialCount: number;
  unmatchedCount: number;
  unmatchedMinor: number;
  draftCount: number;
  collectionRate: number; // 0-1, collected-against-invoices / billed
}

export function summarize(state: WorkspaceState, today: string): FinanceSummary {
  const views = buildInvoiceViews(state, today);
  const issued = views.filter((v) => v.status === "issued");
  const open = openInvoices(views);
  const overdue = open.filter((v) => v.displayStatus === "overdue");
  const completed = state.payments.filter((p) => p.status === "completed");
  const thisMonth = monthKey(today);
  const unmatched = completed.filter((p) => !p.invoiceId);

  const billedMinor = issued.reduce((s, v) => s + v.totals.totalMinor, 0);
  const appliedMinor = issued.reduce((s, v) => s + Math.min(v.paidMinor, v.totals.totalMinor), 0);

  return {
    billedMinor,
    collectedMinor: completed.reduce((s, p) => s + p.amountMinor, 0),
    collectedThisMonthMinor: completed
      .filter((p) => monthKey(p.receivedAt) === thisMonth)
      .reduce((s, p) => s + p.amountMinor, 0),
    outstandingMinor: open.reduce((s, v) => s + v.balanceMinor, 0),
    outstandingCount: open.length,
    overdueMinor: overdue.reduce((s, v) => s + v.balanceMinor, 0),
    overdueCount: overdue.length,
    partialCount: open.filter((v) => v.paidMinor > 0).length,
    unmatchedCount: unmatched.length,
    unmatchedMinor: unmatched.reduce((s, p) => s + p.amountMinor, 0),
    draftCount: views.filter((v) => v.status === "draft").length,
    collectionRate: billedMinor === 0 ? 0 : appliedMinor / billedMinor,
  };
}

export interface MonthlyPoint {
  key: string;
  label: string;
  billedMinor: number;
  collectedMinor: number;
}

export function monthlySeries(state: WorkspaceState, today: string, months = 6): MonthlyPoint[] {
  const views = buildInvoiceViews(state, today).filter((v) => v.status === "issued");
  return lastMonthKeys(today, months).map((key) => ({
    key,
    label: monthLabel(key),
    billedMinor: views.filter((v) => monthKey(v.issueDate) === key).reduce((s, v) => s + v.totals.totalMinor, 0),
    collectedMinor: state.payments
      .filter((p) => p.status === "completed" && monthKey(p.receivedAt) === key)
      .reduce((s, p) => s + p.amountMinor, 0),
  }));
}

export interface AgingBucket {
  label: string;
  minDays: number;
  maxDays: number;
  amountMinor: number;
  count: number;
}

/** Accounts-receivable aging by days past due. "Current" = not yet due. */
export function agingBuckets(views: InvoiceView[], today: string): AgingBucket[] {
  const defs: Omit<AgingBucket, "amountMinor" | "count">[] = [
    { label: "Current", minDays: -Infinity, maxDays: 0 },
    { label: "1–30 days", minDays: 1, maxDays: 30 },
    { label: "31–60 days", minDays: 31, maxDays: 60 },
    { label: "61–90 days", minDays: 61, maxDays: 90 },
    { label: "90+ days", minDays: 91, maxDays: Infinity },
  ];
  const open = openInvoices(views);
  return defs.map((d) => {
    const inBucket = open.filter((v) => {
      const late = daysBetween(v.dueDate, today);
      return late >= d.minDays && late <= d.maxDays;
    });
    return { ...d, amountMinor: inBucket.reduce((s, v) => s + v.balanceMinor, 0), count: inBucket.length };
  });
}

export interface CustomerSummary {
  customer: Customer;
  invoiceCount: number;
  billedMinor: number;
  paidMinor: number;
  outstandingMinor: number;
  overdueMinor: number;
  lastActivity: string | null;
}

export function customerSummaries(state: WorkspaceState, today: string): CustomerSummary[] {
  const views = buildInvoiceViews(state, today);
  return state.customers.map((customer) => {
    const mine = views.filter((v) => v.customerId === customer.id);
    const issued = mine.filter((v) => v.status === "issued");
    const open = openInvoices(mine);
    const dates = [
      ...mine.map((v) => v.issueDate),
      ...state.payments.filter((p) => p.customerId === customer.id).map((p) => p.receivedAt),
    ].sort();
    return {
      customer,
      invoiceCount: mine.length,
      billedMinor: issued.reduce((s, v) => s + v.totals.totalMinor, 0),
      paidMinor: issued.reduce((s, v) => s + v.paidMinor, 0),
      outstandingMinor: open.reduce((s, v) => s + v.balanceMinor, 0),
      overdueMinor: open.filter((v) => v.displayStatus === "overdue").reduce((s, v) => s + v.balanceMinor, 0),
      lastActivity: dates.length ? dates[dates.length - 1]! : null,
    };
  });
}

export function paymentMethodMix(payments: Payment[]): { method: Payment["method"]; amountMinor: number; count: number }[] {
  const map = new Map<Payment["method"], { amountMinor: number; count: number }>();
  for (const p of payments.filter((x) => x.status === "completed")) {
    const cur = map.get(p.method) ?? { amountMinor: 0, count: 0 };
    map.set(p.method, { amountMinor: cur.amountMinor + p.amountMinor, count: cur.count + 1 });
  }
  return [...map.entries()].map(([method, v]) => ({ method, ...v })).sort((a, b) => b.amountMinor - a.amountMinor);
}
