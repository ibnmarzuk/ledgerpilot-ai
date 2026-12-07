"use client";

import * as React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Building2, Mail, MapPin, Phone, Plus, User } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { InvoiceStatusBadge, METHOD_LABEL } from "@/components/shared/status-badge";
import { useWorkspace } from "@/features/workspace/store";
import { formatDate } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { customerSummaries } from "@/services/finance";

export function CustomerDetail() {
  const { id } = useParams<{ id: string }>();
  const { state, invoiceViews, today } = useWorkspace();

  const summary = React.useMemo(() => customerSummaries(state, today).find((s) => s.customer.id === id), [state, today, id]);
  const invoices = invoiceViews.filter((v) => v.customerId === id);
  const payments = state.payments.filter((p) => p.customerId === id).sort((a, b) => b.receivedAt.localeCompare(a.receivedAt));

  if (!summary) {
    return (
      <Card>
        <EmptyState title="Customer not found" action={<Button asChild variant="primary" size="sm"><Link href="/customers">Back to customers</Link></Button>} />
      </Card>
    );
  }
  const c = summary.customer;

  return (
    <>
      <PageHeader
        back={{ href: "/customers", label: "All customers" }}
        title={c.name}
        description={`Customer since ${formatDate(c.createdAt, "long")}`}
        actions={
          <Button asChild variant="primary">
            <Link href={`/invoices/new?customer=${c.id}`}>
              <Plus /> New invoice
            </Link>
          </Button>
        }
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <StatCard label="Total billed" value={formatMoney(summary.billedMinor)} sub={`${summary.invoiceCount} invoices`} />
        <StatCard label="Total paid" value={formatMoney(summary.paidMinor)} />
        <StatCard
          label="Outstanding"
          value={formatMoney(summary.outstandingMinor)}
          tone={summary.overdueMinor > 0 ? "danger" : "default"}
          sub={summary.overdueMinor > 0 ? `${formatMoney(summary.overdueMinor)} overdue` : "Nothing overdue"}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
        <Card className="self-start">
          <CardHeader>
            <CardTitle>Contact</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3.5 text-sm">
            {[
              { icon: Building2, text: c.name },
              { icon: User, text: c.contactName || "No contact person" },
              { icon: Mail, text: c.email, href: `mailto:${c.email}` },
              { icon: Phone, text: c.phone || "No phone" },
              { icon: MapPin, text: c.address || "No address" },
            ].map(({ icon: Icon, text, href }) => (
              <div key={text} className="flex items-start gap-3">
                <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                {href ? (
                  <a href={href} className="break-all hover:text-primary">
                    {text}
                  </a>
                ) : (
                  <span>{text}</span>
                )}
              </div>
            ))}
            {c.notes && <p className="mt-2 rounded-md border border-border bg-background p-3 text-xs text-muted-foreground">{c.notes}</p>}
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card className="overflow-hidden">
            <CardHeader>
              <CardTitle>Invoice history</CardTitle>
            </CardHeader>
            {invoices.length === 0 ? (
              <EmptyState title="No invoices yet" description="Create the first invoice for this customer." />
            ) : (
              <Table>
                <THead>
                  <TR className="hover:bg-transparent">
                    <TH>Invoice</TH>
                    <TH className="hidden sm:table-cell">Due</TH>
                    <TH>Status</TH>
                    <TH className="text-right">Total</TH>
                    <TH className="text-right">Balance</TH>
                  </TR>
                </THead>
                <TBody>
                  {invoices.map((v) => (
                    <TR key={v.id}>
                      <TD>
                        <Link href={`/invoices/${v.id}`} className="font-medium hover:text-primary">
                          {v.number}
                        </Link>
                      </TD>
                      <TD className="hidden whitespace-nowrap text-muted-foreground sm:table-cell">{formatDate(v.dueDate)}</TD>
                      <TD>
                        <InvoiceStatusBadge status={v.displayStatus} partial={v.paidMinor > 0} />
                      </TD>
                      <TD className="tabular text-right">{formatMoney(v.totals.totalMinor)}</TD>
                      <TD className="tabular text-right font-medium">{v.status === "draft" ? "—" : formatMoney(v.balanceMinor)}</TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
            )}
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Payments received</CardTitle>
            </CardHeader>
            <CardContent className="pt-0">
              {payments.length === 0 ? (
                <EmptyState title="No payments linked yet" />
              ) : (
                <ul className="divide-y divide-border">
                  {payments.map((p) => (
                    <li key={p.id} className="flex items-center gap-3 py-3">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">{p.reference || "No reference"}</p>
                        <p className="text-xs text-muted-foreground">
                          {formatDate(p.receivedAt)} · {METHOD_LABEL[p.method]}
                        </p>
                      </div>
                      <p className="tabular text-sm font-medium text-success">+{formatMoney(p.amountMinor)}</p>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}
