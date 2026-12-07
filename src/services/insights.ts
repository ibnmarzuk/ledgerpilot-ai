import { daysBetween, monthKey, addDays } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { pluralize } from "@/lib/utils";
import { openInvoices, summarize } from "@/services/finance";
import type { ReconciliationResult } from "@/services/reconciliation";
import type { InvoiceView, WorkspaceState } from "@/types";

export type InsightTone = "danger" | "warning" | "info" | "success";

export interface Insight {
  id: string;
  tone: InsightTone;
  title: string;
  body: string;
  href: string;
  cta: string;
}

/**
 * Rule-based insights computed directly from workspace data.
 * These are deterministic — no AI model is involved in producing them.
 */
export function buildInsights(
  state: WorkspaceState,
  views: InvoiceView[],
  recon: ReconciliationResult,
  today: string,
): Insight[] {
  const insights: Insight[] = [];
  const summary = summarize(state, today);
  const open = openInvoices(views);

  const overdue = open.filter((v) => v.displayStatus === "overdue").sort((a, b) => b.balanceMinor - a.balanceMinor);
  if (overdue.length) {
    const top = overdue[0]!;
    insights.push({
      id: "overdue",
      tone: "danger",
      title: `${pluralize(overdue.length, "invoice")} overdue — ${formatMoney(summary.overdueMinor)}`,
      body: `Largest is ${top.number} for ${top.customerName}: ${formatMoney(top.balanceMinor)}, ${pluralize(top.daysOverdue, "day")} past due.`,
      href: "/invoices?status=overdue",
      cta: "Review overdue",
    });
  }

  const exact = recon.suggestions.filter((s) => s.kind === "exact");
  const needsReview = recon.suggestions.length + recon.unmatched.length;
  if (needsReview) {
    insights.push({
      id: "recon",
      tone: "warning",
      title: `${pluralize(needsReview, "payment")} awaiting reconciliation — ${formatMoney(summary.unmatchedMinor)}`,
      body: exact.length
        ? `${pluralize(exact.length, "exact match", "exact matches")} ready for your confirmation. ${recon.unmatched.length ? `${recon.unmatched.length === 1 ? "1 payment has" : `${recon.unmatched.length} payments have`} no viable match.` : ""}`
        : `No exact matches — ${pluralize(recon.suggestions.length, "suggestion")} need a human decision.`,
      href: "/reconciliation",
      cta: "Open reconciliation",
    });
  }

  const dueSoon = open.filter((v) => v.displayStatus !== "overdue" && v.dueDate <= addDays(today, 7));
  if (dueSoon.length) {
    insights.push({
      id: "due-soon",
      tone: "info",
      title: `${pluralize(dueSoon.length, "invoice")} due within 7 days`,
      body: dueSoon
        .slice(0, 3)
        .map((v) => `${v.number} (${formatMoney(v.balanceMinor)}, ${daysBetween(today, v.dueDate) === 0 ? "today" : `in ${daysBetween(today, v.dueDate)}d`})`)
        .join(" · "),
      href: "/invoices?status=pending",
      cta: "View invoices",
    });
  }

  // Concentration risk: one customer holding most of the receivables.
  const byCustomer = new Map<string, number>();
  for (const v of open) byCustomer.set(v.customerName, (byCustomer.get(v.customerName) ?? 0) + v.balanceMinor);
  const topEntry = [...byCustomer.entries()].sort((a, b) => b[1] - a[1])[0];
  if (topEntry && summary.outstandingMinor > 0) {
    const share = topEntry[1] / summary.outstandingMinor;
    if (share >= 0.3) {
      insights.push({
        id: "concentration",
        tone: "warning",
        title: `${topEntry[0]} holds ${Math.round(share * 100)}% of receivables`,
        body: `${formatMoney(topEntry[1])} of ${formatMoney(summary.outstandingMinor)} outstanding sits with one customer.`,
        href: "/customers",
        cta: "View customers",
      });
    }
  }

  // Month-over-month cash collected.
  const thisMonth = monthKey(today);
  const prevDate = new Date(`${thisMonth}-01T00:00:00Z`);
  prevDate.setUTCMonth(prevDate.getUTCMonth() - 1);
  const prevKey = prevDate.toISOString().slice(0, 7);
  const prevCollected = state.payments
    .filter((p) => p.status === "completed" && monthKey(p.receivedAt) === prevKey)
    .reduce((s, p) => s + p.amountMinor, 0);
  if (prevCollected > 0) {
    const change = ((summary.collectedThisMonthMinor - prevCollected) / prevCollected) * 100;
    insights.push({
      id: "mom",
      tone: change >= 0 ? "success" : "info",
      title: `Cash collected this month: ${formatMoney(summary.collectedThisMonthMinor)}`,
      body: `${change >= 0 ? "Up" : "Down"} ${Math.abs(Math.round(change))}% vs last month (${formatMoney(prevCollected)}). Note: the month is not over yet.`,
      href: "/reports",
      cta: "See reports",
    });
  }

  if (summary.draftCount) {
    insights.push({
      id: "drafts",
      tone: "info",
      title: `${pluralize(summary.draftCount, "draft invoice")} not yet issued`,
      body: "Drafts are not counted as revenue or receivables until you issue them.",
      href: "/invoices?status=draft",
      cta: "View drafts",
    });
  }

  return insights;
}
