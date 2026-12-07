"use client";

import * as React from "react";
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { METHOD_LABEL } from "@/components/shared/status-badge";
import { ChartLegend, RevenueChart } from "@/features/dashboard/revenue-chart";
import { useWorkspace } from "@/features/workspace/store";
import { formatMoney, minorToInput } from "@/lib/money";
import { downloadFile, toCsv } from "@/lib/csv";
import { agingBuckets, customerSummaries, monthlySeries, paymentMethodMix, summarize } from "@/services/finance";

export function ReportsView() {
  const { state, invoiceViews, today } = useWorkspace();

  const summary = React.useMemo(() => summarize(state, today), [state, today]);
  const series = React.useMemo(() => monthlySeries(state, today, 6), [state, today]);
  const aging = React.useMemo(() => agingBuckets(invoiceViews, today), [invoiceViews, today]);
  const byCustomer = React.useMemo(
    () => customerSummaries(state, today).filter((c) => c.billedMinor > 0).sort((a, b) => b.billedMinor - a.billedMinor),
    [state, today],
  );
  const mix = React.useMemo(() => paymentMethodMix(state.payments), [state.payments]);
  const maxBilled = Math.max(1, ...byCustomer.map((c) => c.billedMinor));
  const mixTotal = mix.reduce((s, m) => s + m.amountMinor, 0) || 1;

  const exportInvoices = () =>
    downloadFile(
      "ledgerpilot-invoices.csv",
      toCsv(
        ["Number", "Customer", "Status", "Issued", "Due", "Subtotal", "Tax", "Total", "Paid", "Balance"],
        invoiceViews.map((v) => [v.number, v.customerName, v.displayStatus, v.issueDate, v.dueDate, minorToInput(v.totals.subtotalMinor), minorToInput(v.totals.taxMinor), minorToInput(v.totals.totalMinor), minorToInput(v.paidMinor), minorToInput(v.balanceMinor)]),
      ),
    );
  const exportPayments = () =>
    downloadFile(
      "ledgerpilot-payments.csv",
      toCsv(
        ["Date", "Payer", "Reference", "Method", "Status", "Amount", "Invoice", "Matched"],
        state.payments.map((p) => [p.receivedAt, p.payerName, p.reference, METHOD_LABEL[p.method], p.status, minorToInput(p.amountMinor), invoiceViews.find((v) => v.id === p.invoiceId)?.number ?? "", p.invoiceId ? "yes" : "no"]),
      ),
    );

  return (
    <>
      <PageHeader
        title="Reports"
        description="Receivables aging, revenue trends and customer concentration — all computed from your records."
        actions={
          <>
            <Button variant="outline" onClick={exportInvoices}>
              <Download /> Invoices CSV
            </Button>
            <Button variant="outline" onClick={exportPayments}>
              <Download /> Payments CSV
            </Button>
          </>
        }
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Billed" value={formatMoney(summary.billedMinor)} tone="primary" />
        <StatCard label="Collected (cash in)" value={formatMoney(summary.collectedMinor)} />
        <StatCard label="Outstanding" value={formatMoney(summary.outstandingMinor)} />
        <StatCard label="Collection rate" value={`${Math.round(summary.collectionRate * 100)}%`} sub="Applied payments ÷ billed" />
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Receivables aging</CardTitle>
              <CardDescription>Open balances by days past due date</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <div className="h-64" role="img" aria-label={`Receivables aging. ${aging.map((a) => `${a.label}: ${formatMoney(a.amountMinor)}`).join("; ")}`}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={aging.map((a) => ({ label: a.label, amount: a.amountMinor / 100, count: a.count }))} margin={{ top: 8, right: 4, left: -8, bottom: 0 }}>
                  <CartesianGrid vertical={false} stroke="rgb(38 42 38)" strokeDasharray="3 3" />
                  <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: "rgb(140 146 138)", fontSize: 11 }} />
                  <YAxis tickLine={false} axisLine={false} width={52} tick={{ fill: "rgb(140 146 138)", fontSize: 12 }} tickFormatter={(v: number) => formatMoney(v * 100, { compact: true })} />
                  <Tooltip
                    cursor={{ fill: "rgb(255 255 255 / 0.03)" }}
                    content={({ active, payload }) =>
                      active && payload?.length ? (
                        <div className="rounded-md border border-border bg-surface px-3 py-2 text-xs shadow-2xl">
                          <p className="font-medium">{payload[0]!.payload.label}</p>
                          <p className="tabular text-muted-foreground">{formatMoney(Math.round(Number(payload[0]!.value) * 100))} · {payload[0]!.payload.count} invoices</p>
                        </div>
                      ) : null
                    }
                  />
                  <Bar dataKey="amount" radius={[4, 4, 0, 0]} maxBarSize={44}>
                    {aging.map((a, i) => (
                      <Cell key={a.label} fill={i === 0 ? "rgb(198 255 61)" : i === 1 ? "rgb(251 191 36)" : "rgb(255 107 107)"} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>Billed vs collected</CardTitle>
              <CardDescription>Monthly, last 6 months</CardDescription>
            </div>
            <ChartLegend />
          </CardHeader>
          <CardContent>
            <RevenueChart data={series} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>Revenue by customer</CardTitle>
              <CardDescription>Total billed on issued invoices</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <ul className="space-y-3.5">
              {byCustomer.map((c) => (
                <li key={c.customer.id}>
                  <div className="mb-1 flex justify-between gap-3 text-sm">
                    <span className="truncate">{c.customer.name}</span>
                    <span className="tabular shrink-0 font-medium">{formatMoney(c.billedMinor)}</span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-surface-2" role="img" aria-label={`${Math.round((c.billedMinor / maxBilled) * 100)}% of top customer`}>
                    <div className="h-full rounded-full bg-primary" style={{ width: `${(c.billedMinor / maxBilled) * 100}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>Payment methods</CardTitle>
              <CardDescription>Completed payments by method</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <ul className="space-y-3.5">
              {mix.map((m) => (
                <li key={m.method}>
                  <div className="mb-1 flex justify-between text-sm">
                    <span>
                      {METHOD_LABEL[m.method]} <span className="text-xs text-muted-foreground">· {m.count}</span>
                    </span>
                    <span className="tabular font-medium">
                      {formatMoney(m.amountMinor)} <span className="text-xs font-normal text-muted-foreground">{Math.round((m.amountMinor / mixTotal) * 100)}%</span>
                    </span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-surface-2">
                    <div className="h-full rounded-full bg-info" style={{ width: `${(m.amountMinor / mixTotal) * 100}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
