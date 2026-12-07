"use client";

import * as React from "react";
import Link from "next/link";
import { Plus, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Select } from "@/components/ui/form";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { SearchInput } from "@/components/shared/search-input";
import { StatCard } from "@/components/shared/stat-card";
import { METHOD_LABEL, PaymentStatusBadge, ReconBadge } from "@/components/shared/status-badge";
import { PaymentFormDialog } from "@/features/payments/payment-form-dialog";
import { useWorkspace } from "@/features/workspace/store";
import { formatDate } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";
import type { Payment } from "@/types";

export function PaymentsView() {
  const { state, invoiceViews } = useWorkspace();
  const [query, setQuery] = React.useState("");
  const [method, setMethod] = React.useState("all");
  const [match, setMatch] = React.useState<"all" | "matched" | "unmatched">("all");
  const [formOpen, setFormOpen] = React.useState(false);
  const [selected, setSelected] = React.useState<Payment | null>(null);

  const rows = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...state.payments]
      .sort((a, b) => b.receivedAt.localeCompare(a.receivedAt))
      .filter(
        (p) =>
          (method === "all" || p.method === method) &&
          (match === "all" || (match === "matched") === !!p.invoiceId) &&
          (!q || p.payerName.toLowerCase().includes(q) || p.reference.toLowerCase().includes(q)),
      );
  }, [state.payments, query, method, match]);

  const completed = state.payments.filter((p) => p.status === "completed");
  const unmatched = completed.filter((p) => !p.invoiceId);
  const pending = state.payments.filter((p) => p.status === "pending");
  const invoiceNo = (id: string | null) => (id ? invoiceViews.find((v) => v.id === id)?.number : undefined);

  return (
    <>
      <PageHeader
        title="Payments"
        description="Every payment received, with its method, status and linked invoice."
        actions={
          <Button variant="primary" onClick={() => setFormOpen(true)}>
            <Plus /> Record payment
          </Button>
        }
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <StatCard label="Completed" value={formatMoney(completed.reduce((s, p) => s + p.amountMinor, 0))} sub={`${completed.length} payments`} icon={<Wallet />} tone="primary" />
        <StatCard label="Unmatched" value={formatMoney(unmatched.reduce((s, p) => s + p.amountMinor, 0))} sub={<Link href="/reconciliation" className="text-primary hover:underline">{unmatched.length} to reconcile →</Link>} />
        <StatCard label="Pending clearance" value={formatMoney(pending.reduce((s, p) => s + p.amountMinor, 0))} sub={`${pending.length} not yet counted`} />
      </div>

      <div className="mb-4 flex flex-col gap-3 sm:flex-row">
        <SearchInput label="Search payments" value={query} onChange={setQuery} placeholder="Search payer or reference…" className="sm:w-72" />
        <Select aria-label="Filter by method" value={method} onChange={(e) => setMethod(e.target.value)} className="sm:w-44">
          <option value="all">All methods</option>
          {Object.entries(METHOD_LABEL).map(([k, l]) => (
            <option key={k} value={k}>
              {l}
            </option>
          ))}
        </Select>
        <Select aria-label="Filter by match state" value={match} onChange={(e) => setMatch(e.target.value as typeof match)} className="sm:w-44">
          <option value="all">Matched & unmatched</option>
          <option value="matched">Matched only</option>
          <option value="unmatched">Unmatched only</option>
        </Select>
      </div>

      <Card className="overflow-hidden">
        {rows.length === 0 ? (
          <EmptyState icon={<Wallet />} title="No payments match" description="Adjust the filters or record a new payment." />
        ) : (
          <Table>
            <THead>
              <TR className="hover:bg-transparent">
                <TH>Date</TH>
                <TH>Payer</TH>
                <TH className="hidden lg:table-cell">Reference</TH>
                <TH className="hidden md:table-cell">Method</TH>
                <TH>Status</TH>
                <TH className="hidden sm:table-cell">Invoice</TH>
                <TH className="text-right">Amount</TH>
              </TR>
            </THead>
            <TBody>
              {rows.map((p) => (
                <TR key={p.id} className="cursor-pointer" onClick={() => setSelected(p)}>
                  <TD className="whitespace-nowrap text-muted-foreground">{formatDate(p.receivedAt)}</TD>
                  <TD>
                    <button
                      className="text-left font-medium hover:text-primary focus-visible:text-primary"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelected(p);
                      }}
                    >
                      {p.payerName}
                    </button>
                  </TD>
                  <TD className="hidden max-w-48 truncate text-muted-foreground lg:table-cell">{p.reference || "—"}</TD>
                  <TD className="hidden text-muted-foreground md:table-cell">{METHOD_LABEL[p.method]}</TD>
                  <TD>
                    <PaymentStatusBadge status={p.status} />
                  </TD>
                  <TD className="hidden sm:table-cell">{p.invoiceId ? <span className="font-medium">{invoiceNo(p.invoiceId)}</span> : <ReconBadge applied={false} />}</TD>
                  <TD className={cn("tabular text-right font-medium", p.status === "failed" && "text-muted-foreground line-through")}>{formatMoney(p.amountMinor)}</TD>
                </TR>
              ))}
            </TBody>
          </Table>
        )}
      </Card>

      <PaymentFormDialog open={formOpen} onOpenChange={setFormOpen} />
      <PaymentDetail payment={selected} onClose={() => setSelected(null)} />
    </>
  );
}

function PaymentDetail({ payment, onClose }: { payment: Payment | null; onClose: () => void }) {
  const { state, invoiceViews } = useWorkspace();
  const inv = payment?.invoiceId ? invoiceViews.find((v) => v.id === payment.invoiceId) : undefined;
  const customer = payment?.customerId ? state.customers.find((c) => c.id === payment.customerId) : undefined;
  const history = payment
    ? state.auditLogs.filter((l) => l.entityId === payment.id || state.matches.some((m) => m.paymentId === payment.id && m.id === l.entityId))
    : [];

  return (
    <Dialog open={!!payment} onOpenChange={(o) => !o && onClose()}>
      {payment && (
        <DialogContent title={`Payment from ${payment.payerName}`} description={`${formatDate(payment.receivedAt, "long")} · ${METHOD_LABEL[payment.method]}`} side="right">
          <div className="space-y-5">
            <div className="rounded-lg border border-border bg-background p-4">
              <p className="text-xs text-muted-foreground">Amount</p>
              <p className="tabular mt-1 text-3xl font-semibold tracking-tight">{formatMoney(payment.amountMinor)}</p>
              <div className="mt-3 flex gap-2">
                <PaymentStatusBadge status={payment.status} />
                <ReconBadge applied={!!payment.invoiceId} />
              </div>
            </div>
            <dl className="space-y-3 text-sm">
              {[
                ["Reference", payment.reference || "—"],
                ["Source", payment.source === "bank_feed" ? "Bank feed (demo)" : payment.source === "receipt" ? "Receipt upload" : "Manual entry"],
                ["Customer", customer?.name ?? "Not linked"],
                ["Notes", payment.narration || "—"],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between gap-6">
                  <dt className="text-muted-foreground">{k}</dt>
                  <dd className="text-right">{v}</dd>
                </div>
              ))}
              <div className="flex justify-between gap-6">
                <dt className="text-muted-foreground">Linked invoice</dt>
                <dd className="text-right">
                  {inv ? (
                    <Link href={`/invoices/${inv.id}`} className="font-medium text-primary hover:underline">
                      {inv.number}
                    </Link>
                  ) : (
                    <Link href="/reconciliation" className="text-warning hover:underline">
                      Unmatched — reconcile
                    </Link>
                  )}
                </dd>
              </div>
            </dl>
            {history.length > 0 && (
              <div>
                <p className="mb-2 text-xs font-medium uppercase tracking-wider text-muted-foreground">Transaction history</p>
                <ul className="space-y-2.5 border-l border-border pl-4">
                  {history.map((h) => (
                    <li key={h.id} className="relative text-xs">
                      <span className="absolute -left-[21px] top-1.5 size-2 rounded-full bg-primary/70" />
                      <p>{h.summary}</p>
                      <p className="text-muted-foreground">{formatDate(h.at.slice(0, 10))} · {h.actor}</p>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </DialogContent>
      )}
    </Dialog>
  );
}
