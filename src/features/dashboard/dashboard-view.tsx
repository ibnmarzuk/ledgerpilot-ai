"use client";

import * as React from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Banknote,
  MessageSquare,
  CircleDollarSign,
  FileClock,
  GitCompareArrows,
  Receipt,
} from "lucide-react";
import { useToast } from "@/components/ui/toast";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { InvoiceStatusBadge, PaymentStatusBadge } from "@/components/shared/status-badge";
import { ChartLegend, RevenueChart } from "@/features/dashboard/revenue-chart";
import { useReconciliation, useWorkspace } from "@/features/workspace/store";
import { formatDate, relativeDay } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { cn, pluralize } from "@/lib/utils";
import { monthlySeries, openInvoices, summarize } from "@/services/finance";
import { buildInsights } from "@/services/insights";

const toneRing = {
  danger: "border-danger/30 bg-danger/[0.06]",
  warning: "border-warning/30 bg-warning/[0.06]",
  info: "border-info/30 bg-info/[0.06]",
  success: "border-success/30 bg-success/[0.06]",
} as const;
const toneText = { danger: "text-danger", warning: "text-warning", info: "text-info", success: "text-success" } as const;

export function DashboardView() {
  const { state, invoiceViews, today, mode, loadSample } = useWorkspace();
  const toast = useToast();
  const [loadingSample, setLoadingSample] = React.useState(false);
  const hasSample = state.auditLogs.some((l) => l.action === "sample.loaded");
  async function onLoadSample() {
    setLoadingSample(true);
    try {
      await loadSample();
      toast({ tone: "success", title: "Sample data loaded", description: "Fictional records so you can look around. Remove them any time in Settings." });
    } catch (err) {
      toast({ tone: "error", title: "Couldn't load sample data", description: err instanceof Error ? err.message : undefined });
    } finally {
      setLoadingSample(false);
    }
  }
  const recon = useReconciliation();

  const summary = React.useMemo(() => summarize(state, today), [state, today]);
  const series = React.useMemo(() => monthlySeries(state, today, 6), [state, today]);
  const insights = React.useMemo(() => buildInsights(state, invoiceViews, recon, today), [state, invoiceViews, recon, today]);

  const outstanding = React.useMemo(
    () =>
      openInvoices(invoiceViews)
        .sort((a, b) => (a.dueDate === b.dueDate ? b.balanceMinor - a.balanceMinor : a.dueDate.localeCompare(b.dueDate)))
        .slice(0, 6),
    [invoiceViews],
  );
  const recent = React.useMemo(
    () => [...state.payments].sort((a, b) => b.receivedAt.localeCompare(a.receivedAt)).slice(0, 6),
    [state.payments],
  );
  const activity = state.auditLogs.filter((l) => l.entityType === "match" || l.action.startsWith("payment")).slice(0, 5);
  const queue = recon.suggestions.length + recon.unmatched.length;

  return (
    <>
      <PageHeader
        title={mode === "demo" ? "Good morning, Demo Operator" : "Welcome back"}
        description={`Here's where ${state.business.name} stands today, ${formatDate(today, "long")}.`}
        actions={
          <>
            <Button asChild variant="secondary">
              <Link href="/finance-agent">
                <MessageSquare /> Ask the assistant
              </Link>
            </Button>
            <Button asChild variant="primary">
              <Link href="/invoices/new">New invoice</Link>
            </Button>
          </>
        }
      />

      {hasSample && (
        <p className="mb-4 rounded-lg border border-info/30 bg-info/[0.06] px-4 py-2.5 text-sm text-info">
          You are looking at fictional sample data.{" "}
          <Link href="/settings" className="font-medium underline underline-offset-2">Remove it in Settings</Link> when you are ready to use your own.
        </p>
      )}

      {state.customers.length === 0 && state.invoices.length === 0 && (
        <Card className="mb-6">
          <CardHeader>
            <div>
              <CardTitle>Get started in three steps</CardTitle>
              <CardDescription>Your workspace is empty. Once you add a few records, this page fills in on its own.</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-3">
            {[
              { n: 1, title: "Add a customer", body: "Someone you invoice.", href: "/customers", cta: "Add customer" },
              { n: 2, title: "Create an invoice", body: "Send it to that customer.", href: "/invoices/new", cta: "New invoice" },
              { n: 3, title: "Record a payment", body: "Then match it to the invoice.", href: "/payments", cta: "Record payment" },
            ].map((s) => (
              <Link key={s.n} href={s.href} className="group rounded-lg border border-border bg-background p-4 transition-colors hover:border-primary/40">
                <span className="flex size-7 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">{s.n}</span>
                <p className="mt-3 text-sm font-semibold">{s.title}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">{s.body}</p>
                <span className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-primary">
                  {s.cta} <ArrowRight className="size-3 transition-transform group-hover:translate-x-0.5" />
                </span>
              </Link>
            ))}
          </CardContent>
          {mode === "database" && (
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-6 py-4">
              <p className="text-sm text-muted-foreground">Just looking around? Fill this workspace with fictional customers, invoices and payments.</p>
              <Button variant="outline" onClick={onLoadSample} disabled={loadingSample}>
                {loadingSample ? "Loading…" : "Load sample data"}
              </Button>
            </div>
          )}
        </Card>
      )}

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          tone="primary"
          label="Total revenue (billed)"
          value={formatMoney(summary.billedMinor)}
          icon={<CircleDollarSign />}
          sub={`${Math.round(summary.collectionRate * 100)}% collected against issued invoices`}
          style={{ animationDelay: "0ms" }}
        />
        <StatCard
          label="Outstanding invoices"
          value={formatMoney(summary.outstandingMinor)}
          icon={<FileClock />}
          sub={`${pluralize(summary.outstandingCount, "open invoice")}`}
          style={{ animationDelay: "60ms" }}
        />
        <StatCard
          label="Payments received"
          value={formatMoney(summary.collectedMinor)}
          icon={<Banknote />}
          sub={`${formatMoney(summary.collectedThisMonthMinor)} this month`}
          style={{ animationDelay: "120ms" }}
        />
        <StatCard
          tone="danger"
          label="Overdue invoices"
          value={formatMoney(summary.overdueMinor)}
          icon={<AlertTriangle />}
          sub={`${pluralize(summary.overdueCount, "invoice")} past due`}
          style={{ animationDelay: "180ms" }}
        />
      </div>

      <div className="mb-6 grid gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader>
            <div>
              <CardTitle>Billed vs collected</CardTitle>
              <CardDescription>Last 6 months · invoices by issue date, cash by payment date</CardDescription>
            </div>
            <ChartLegend />
          </CardHeader>
          <CardContent>
            <RevenueChart data={series} height={340} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle className="flex items-center gap-2">
                Highlights
              </CardTitle>
              <CardDescription>Worked out from your invoices and payments</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {insights.length === 0 && <EmptyState title="Nothing to flag" description={state.invoices.length === 0 ? "Highlights appear here once you have invoices and payments." : "Your receivables and payments look healthy."} />}
            {insights.slice(0, 4).map((i) => (
              <Link
                key={i.id}
                href={i.href}
                className={cn("group block rounded-md border p-3 transition-colors hover:bg-surface-2", toneRing[i.tone])}
              >
                <p className={cn("text-[13px] font-medium leading-snug", toneText[i.tone])}>{i.title}</p>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{i.body}</p>
                <span className="mt-2 inline-flex items-center gap-1 text-[11px] font-medium text-foreground/80 group-hover:text-foreground">
                  {i.cta} <ArrowRight className="size-3 transition-transform group-hover:translate-x-0.5" />
                </span>
              </Link>
            ))}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader>
            <div>
              <CardTitle>Outstanding payments</CardTitle>
              <CardDescription>Open invoices, soonest due first</CardDescription>
            </div>
            <Button asChild variant="ghost" size="sm">
              <Link href="/invoices">View all</Link>
            </Button>
          </CardHeader>
          <CardContent className="pt-0">
            {outstanding.length === 0 ? (
              <EmptyState icon={<Receipt />} title="No outstanding invoices" description="Everything issued has been paid." />
            ) : (
              <ul className="divide-y divide-border">
                {outstanding.map((inv) => (
                  <li key={inv.id}>
                    <Link href={`/invoices/${inv.id}`} className="-mx-2 flex items-center gap-3 rounded-md px-2 py-3 transition-colors hover:bg-surface-2/60">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">{inv.customerName}</p>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {inv.number} · due {formatDate(inv.dueDate)} ({relativeDay(inv.dueDate, today)})
                        </p>
                      </div>
                      <InvoiceStatusBadge status={inv.displayStatus} partial={inv.paidMinor > 0} />
                      <p className="tabular w-24 text-right text-sm font-medium">{formatMoney(inv.balanceMinor)}</p>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle className="flex items-center gap-2">
                <GitCompareArrows className="size-4 text-primary" /> Match payments
              </CardTitle>
              <CardDescription>{queue ? `${pluralize(queue, "payment")} awaiting review` : "Queue is clear"}</CardDescription>
            </div>
            <Button asChild variant="ghost" size="sm">
              <Link href="/reconciliation">Open</Link>
            </Button>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-3 gap-2 text-center">
              {[
                { label: "Exact", value: recon.suggestions.filter((s) => s.kind === "exact").length, tone: "text-success" },
                { label: "To review", value: recon.suggestions.filter((s) => s.kind !== "exact").length, tone: "text-warning" },
                { label: "No match", value: recon.unmatched.length, tone: "text-danger" },
              ].map((s) => (
                <div key={s.label} className="rounded-md border border-border bg-background py-2.5">
                  <p className={cn("tabular text-xl font-semibold", s.tone)}>{s.value}</p>
                  <p className="text-[11px] text-muted-foreground">{s.label}</p>
                </div>
              ))}
            </div>
            <ul className="space-y-3 border-t border-border pt-3">
              {activity.map((a) => (
                <li key={a.id} className="flex gap-2.5 text-xs">
                  <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-primary/70" />
                  <span>
                    <span className="text-foreground/90">{a.summary}</span>
                    <span className="block text-muted-foreground">{formatDate(a.at.slice(0, 10))}</span>
                  </span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>

      <Card className="mt-6">
        <CardHeader>
          <div>
            <CardTitle>Recent transactions</CardTitle>
            <CardDescription>Latest payments, matched or not</CardDescription>
          </div>
          <Button asChild variant="ghost" size="sm">
            <Link href="/payments">All payments</Link>
          </Button>
        </CardHeader>
        <CardContent className="pt-0">
          <ul className="divide-y divide-border">
            {recent.map((p) => (
              <li key={p.id} className="flex items-center gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{p.payerName}</p>
                  <p className="mt-0.5 truncate text-xs text-muted-foreground">
                    {formatDate(p.receivedAt)} · {p.reference || "No reference"}
                  </p>
                </div>
                <span className="hidden sm:inline-flex">
                  <PaymentStatusBadge status={p.status} />
                </span>
                {!p.invoiceId && <Badge tone="warning">Unmatched</Badge>}
                <p className="tabular w-28 text-right text-sm font-medium text-success">+{formatMoney(p.amountMinor)}</p>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </>
  );
}
