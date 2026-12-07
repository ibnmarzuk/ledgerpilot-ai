import { daysBetween, formatDate } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { pluralize } from "@/lib/utils";
import { openInvoices, summarize } from "@/services/finance";
import type { ReconciliationResult } from "@/services/reconciliation";
import type { InvoiceView, MatchSuggestion, WorkspaceState } from "@/types";

/**
 * Finance Agent — grounded answers.
 *
 * Every answer is first computed DETERMINISTICALLY from workspace data. The result
 * (rows + a plain-text `facts` block) is what the user sees in demo mode. When a
 * Gemini key is configured the server may re-phrase `facts` into prose, but the
 * model is never given a way to change data, and cannot invent numbers it was not
 * handed.
 */

export type AgentIntent =
  | "overdue"
  | "revenue"
  | "unmatched"
  | "partial"
  | "attention"
  | "outstanding"
  | "unknown";

export interface AgentRow {
  label: string;
  detail: string;
  amountMinor?: number;
  tone?: "danger" | "warning" | "success" | "info";
  href?: string;
}

export interface AgentAction {
  kind: "confirm_exact_matches";
  label: string;
  description: string;
  suggestions: MatchSuggestion[];
}

export interface AgentAnswer {
  intent: AgentIntent;
  title: string;
  summary: string;
  rows: AgentRow[];
  action?: AgentAction;
  /** Plain-text factual context — the ONLY data an external model is given. */
  facts: string;
}

export const SUGGESTED_QUESTIONS = [
  "Which customers have overdue invoices?",
  "How much revenue did I receive this month?",
  "Which payments remain unmatched?",
  "Which invoices are partially paid?",
  "What needs my attention today?",
] as const;

export function detectIntent(question: string): AgentIntent {
  const q = question.toLowerCase();
  if (/(attention|today|priorit|focus|urgent|to-?do|what should i)/.test(q)) return "attention";
  if (/(unmatched|unreconciled|not matched|reconcil|unapplied)/.test(q)) return "unmatched";
  if (/(partial|part-paid|part paid|instalment|installment)/.test(q)) return "partial";
  if (/(overdue|late|past due|behind)/.test(q)) return "overdue";
  if (/(revenue|received|collected|income|cash in|paid this month|how much.*(paid|month))/.test(q)) return "revenue";
  if (/(owe|outstanding|unpaid|receivable|balance)/.test(q)) return "outstanding";
  return "unknown";
}

interface Ctx {
  state: WorkspaceState;
  views: InvoiceView[];
  recon: ReconciliationResult;
  today: string;
}

function factsFrom(title: string, summary: string, rows: AgentRow[]): string {
  const lines = rows.map((r) => `- ${r.label}: ${r.detail}${r.amountMinor !== undefined ? ` (${formatMoney(r.amountMinor)})` : ""}`);
  return [`TOPIC: ${title}`, `SUMMARY: ${summary}`, ...(lines.length ? ["DETAIL:", ...lines] : [])].join("\n");
}

function overdueAnswer({ views, today }: Ctx): AgentAnswer {
  const overdue = openInvoices(views).filter((v) => v.displayStatus === "overdue");
  const byCustomer = new Map<string, { amount: number; invoices: InvoiceView[] }>();
  for (const v of overdue) {
    const cur = byCustomer.get(v.customerName) ?? { amount: 0, invoices: [] };
    cur.amount += v.balanceMinor;
    cur.invoices.push(v);
    byCustomer.set(v.customerName, cur);
  }
  const rows: AgentRow[] = [...byCustomer.entries()]
    .sort((a, b) => b[1].amount - a[1].amount)
    .map(([name, d]) => ({
      label: name,
      detail: d.invoices
        .map((i) => `${i.number} · ${pluralize(daysBetween(i.dueDate, today), "day")} late${i.paidMinor > 0 ? " · partly paid" : ""}`)
        .join("; "),
      amountMinor: d.amount,
      tone: "danger" as const,
      href: `/invoices?status=overdue`,
    }));
  const total = overdue.reduce((s, v) => s + v.balanceMinor, 0);
  const title = "Customers with overdue invoices";
  const summary = rows.length
    ? `${pluralize(rows.length, "customer")} have ${pluralize(overdue.length, "overdue invoice")}, totalling ${formatMoney(total)}.`
    : "No invoices are overdue. Nice work.";
  return { intent: "overdue", title, summary, rows, facts: factsFrom(title, summary, rows) };
}

function revenueAnswer({ state, today }: Ctx): AgentAnswer {
  const s = summarize(state, today);
  const monthPayments = state.payments
    .filter((p) => p.status === "completed" && p.receivedAt.slice(0, 7) === today.slice(0, 7))
    .sort((a, b) => b.receivedAt.localeCompare(a.receivedAt));
  const rows: AgentRow[] = monthPayments.map((p) => ({
    label: p.payerName,
    detail: `${formatDate(p.receivedAt)} · ${p.reference || "no reference"}${p.invoiceId ? "" : " · unmatched"}`,
    amountMinor: p.amountMinor,
    tone: p.invoiceId ? ("success" as const) : ("warning" as const),
  }));
  const pending = state.payments.filter((p) => p.status === "pending");
  const title = "Cash received this month";
  const summary = `${formatMoney(s.collectedThisMonthMinor)} received in ${pluralize(monthPayments.length, "completed payment")} so far this month (to ${formatDate(today, "long")}).${pending.length ? ` ${pluralize(pending.length, "pending payment")} (${formatMoney(pending.reduce((a, p) => a + p.amountMinor, 0))}) not yet counted.` : ""}`;
  return { intent: "revenue", title, summary, rows, facts: factsFrom(title, summary, rows) };
}

function unmatchedAnswer({ recon, views, state }: Ctx): AgentAnswer {
  const rows: AgentRow[] = [];
  for (const s of recon.suggestions) {
    const inv = views.find((v) => v.id === s.invoiceId);
    const pay = state.payments.find((p) => p.id === s.paymentId);
    rows.push({
      label: `${pay?.payerName ?? "Payment"} → ${inv?.number ?? ""} (${s.kind === "exact" ? "exact" : s.kind === "partial" ? "partial" : "possible"} match)`,
      detail: s.reasons.join(" · "),
      amountMinor: pay?.amountMinor,
      tone: s.kind === "exact" ? "success" : "warning",
      href: "/reconciliation",
    });
  }
  for (const p of recon.unmatched) {
    rows.push({ label: `${p.payerName} — no viable match`, detail: `${p.reference || "no reference"} · ${formatDate(p.receivedAt)}`, amountMinor: p.amountMinor, tone: "danger", href: "/reconciliation" });
  }
  const total = recon.suggestions.length + recon.unmatched.length;
  const exact = recon.suggestions.filter((s) => s.kind === "exact" && s.canConfirm);
  const title = "Unmatched payments";
  const summary = total
    ? `${pluralize(total, "payment")} are not applied to an invoice: ${pluralize(recon.suggestions.length, "has a suggested match", "have suggested matches")}, ${recon.unmatched.length} ${recon.unmatched.length === 1 ? "has" : "have"} none.`
    : "Every completed payment is applied to an invoice.";
  const action: AgentAction | undefined = exact.length
    ? {
        kind: "confirm_exact_matches",
        label: `Confirm ${pluralize(exact.length, "exact match", "exact matches")}`,
        description: "Applies each payment to its matched invoice. This changes invoice balances and is recorded in the audit log.",
        suggestions: exact,
      }
    : undefined;
  return { intent: "unmatched", title, summary, rows, action, facts: factsFrom(title, summary, rows) };
}

function partialAnswer({ views, today }: Ctx): AgentAnswer {
  const partial = openInvoices(views).filter((v) => v.paidMinor > 0);
  const rows: AgentRow[] = partial.map((v) => ({
    label: `${v.number} · ${v.customerName}`,
    detail: `Paid ${formatMoney(v.paidMinor)} of ${formatMoney(v.totals.totalMinor)} · due ${formatDate(v.dueDate)}${v.dueDate < today ? " (overdue)" : ""}`,
    amountMinor: v.balanceMinor,
    tone: v.dueDate < today ? ("danger" as const) : ("warning" as const),
    href: `/invoices/${v.id}`,
  }));
  const title = "Partially paid invoices";
  const summary = rows.length
    ? `${pluralize(rows.length, "invoice")} have been partly paid; ${formatMoney(partial.reduce((s, v) => s + v.balanceMinor, 0))} remains to collect.`
    : "No invoices are partially paid.";
  return { intent: "partial", title, summary, rows, facts: factsFrom(title, summary, rows) };
}

function outstandingAnswer({ views }: Ctx): AgentAnswer {
  const open = openInvoices(views).sort((a, b) => b.balanceMinor - a.balanceMinor);
  const rows: AgentRow[] = open.slice(0, 8).map((v) => ({
    label: `${v.number} · ${v.customerName}`,
    detail: `Due ${formatDate(v.dueDate)}${v.daysOverdue ? ` · ${v.daysOverdue}d overdue` : ""}`,
    amountMinor: v.balanceMinor,
    tone: v.daysOverdue ? ("danger" as const) : undefined,
    href: `/invoices/${v.id}`,
  }));
  const title = "Outstanding balances";
  const summary = `${formatMoney(open.reduce((s, v) => s + v.balanceMinor, 0))} outstanding across ${pluralize(open.length, "invoice")}. Top ${rows.length} shown.`;
  return { intent: "outstanding", title, summary, rows, facts: factsFrom(title, summary, rows) };
}

function attentionAnswer(ctx: Ctx): AgentAnswer {
  const { views, recon, state, today } = ctx;
  const rows: AgentRow[] = [];
  const overdue = openInvoices(views).filter((v) => v.displayStatus === "overdue").sort((a, b) => b.balanceMinor - a.balanceMinor);
  for (const v of overdue.slice(0, 3)) {
    rows.push({ label: `Chase ${v.customerName}`, detail: `${v.number} is ${v.daysOverdue} days overdue`, amountMinor: v.balanceMinor, tone: "danger", href: `/invoices/${v.id}` });
  }
  const exact = recon.suggestions.filter((s) => s.kind === "exact" && s.canConfirm);
  if (exact.length) {
    rows.push({ label: `Confirm ${pluralize(exact.length, "exact match", "exact matches")}`, detail: "Ready for your approval in Reconciliation", tone: "success", href: "/reconciliation" });
  }
  const review = recon.suggestions.length - exact.length;
  if (review > 0) rows.push({ label: `Review ${pluralize(review, "suggested match", "suggested matches")}`, detail: "Possible or partial matches need a human decision", tone: "warning", href: "/reconciliation" });
  if (recon.unmatched.length) rows.push({ label: `Investigate ${pluralize(recon.unmatched.length, "unidentified payment")}`, detail: recon.unmatched.map((p) => `${p.payerName} ${formatMoney(p.amountMinor)}`).join(", "), tone: "danger", href: "/reconciliation" });
  const dueToday = openInvoices(views).filter((v) => v.dueDate >= today && daysBetween(today, v.dueDate) <= 1);
  for (const v of dueToday) rows.push({ label: `${v.number} due ${daysBetween(today, v.dueDate) === 0 ? "today" : "tomorrow"}`, detail: v.customerName, amountMinor: v.balanceMinor, tone: "info", href: `/invoices/${v.id}` });
  const drafts = state.invoices.filter((i) => i.status === "draft");
  if (drafts.length) rows.push({ label: `${pluralize(drafts.length, "draft invoice")} waiting`, detail: drafts.map((d) => d.number).join(", "), tone: "info", href: "/invoices?status=draft" });

  const title = "What needs your attention";
  const summary = rows.length ? `${pluralize(rows.length, "item")} need attention, most urgent first.` : "Nothing urgent. Receivables and reconciliation are in good shape.";
  const action: AgentAction | undefined = exact.length
    ? {
        kind: "confirm_exact_matches",
        label: `Confirm ${pluralize(exact.length, "exact match", "exact matches")}`,
        description: "Applies each payment to its matched invoice. This changes invoice balances and is recorded in the audit log.",
        suggestions: exact,
      }
    : undefined;
  return { intent: "attention", title, summary, rows, action, facts: factsFrom(title, summary, rows) };
}

function unknownAnswer(): AgentAnswer {
  const title = "I can answer questions about your data";
  const summary = "Try one of the suggested questions — overdue invoices, revenue this month, unmatched payments, partially paid invoices, or what needs attention today.";
  return { intent: "unknown", title, summary, rows: [], facts: factsFrom(title, summary, []) };
}

export function answerQuestion(question: string, ctx: Ctx): AgentAnswer {
  switch (detectIntent(question)) {
    case "overdue":
      return overdueAnswer(ctx);
    case "revenue":
      return revenueAnswer(ctx);
    case "unmatched":
      return unmatchedAnswer(ctx);
    case "partial":
      return partialAnswer(ctx);
    case "outstanding":
      return outstandingAnswer(ctx);
    case "attention":
      return attentionAnswer(ctx);
    default:
      return unknownAnswer();
  }
}
