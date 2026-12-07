"use client";

import * as React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { CheckCircle2, Printer, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { useToast } from "@/components/ui/toast";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { InvoiceStatusBadge, METHOD_LABEL, PaymentStatusBadge } from "@/components/shared/status-badge";
import { PaymentFormDialog } from "@/features/payments/payment-form-dialog";
import { useWorkspace } from "@/features/workspace/store";
import { formatDate, relativeDay } from "@/lib/dates";
import { formatBps, formatMoney } from "@/lib/money";
import { lineTotal } from "@/services/finance";

export function InvoiceDetail() {
  const { id } = useParams<{ id: string }>();
  const { state, invoiceViews, today, issueInvoice } = useWorkspace();
  const toast = useToast();
  const [payOpen, setPayOpen] = React.useState(false);
  const [issueOpen, setIssueOpen] = React.useState(false);

  const invoice = invoiceViews.find((v) => v.id === id);
  const customer = state.customers.find((c) => c.id === invoice?.customerId);
  const payments = state.payments.filter((p) => p.invoiceId === id).sort((a, b) => b.receivedAt.localeCompare(a.receivedAt));

  if (!invoice) {
    return (
      <Card>
        <EmptyState title="Invoice not found" description="It may have been removed, or the link is wrong." action={<Button asChild variant="primary" size="sm"><Link href="/invoices">Back to invoices</Link></Button>} />
      </Card>
    );
  }

  const canPay = invoice.status === "issued" && invoice.balanceMinor > 0;

  return (
    <>
      <PageHeader
        back={{ href: "/invoices", label: "All invoices" }}
        title={invoice.number}
        description={`${invoice.customerName} · issued ${formatDate(invoice.issueDate, "long")}`}
        actions={
          <>
            <InvoiceStatusBadge status={invoice.displayStatus} partial={invoice.paidMinor > 0} />
            <Button variant="outline" onClick={() => window.print()}>
              <Printer /> Print
            </Button>
            {invoice.status === "draft" && (
              <Button variant="primary" onClick={() => setIssueOpen(true)}>
                <Send /> Issue invoice
              </Button>
            )}
            {canPay && (
              <Button variant="primary" onClick={() => setPayOpen(true)}>
                Record payment
              </Button>
            )}
          </>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Line items</CardTitle>
            </CardHeader>
            <CardContent className="pt-0">
              <Table>
                <THead>
                  <TR className="hover:bg-transparent">
                    <TH className="pl-0">Description</TH>
                    <TH className="text-right">Qty</TH>
                    <TH className="text-right">Unit price</TH>
                    <TH className="pr-0 text-right">Amount</TH>
                  </TR>
                </THead>
                <TBody>
                  {invoice.items.map((it) => (
                    <TR key={it.id}>
                      <TD className="pl-0">{it.description}</TD>
                      <TD className="tabular text-right text-muted-foreground">{it.quantity}</TD>
                      <TD className="tabular text-right text-muted-foreground">{formatMoney(it.unitPriceMinor)}</TD>
                      <TD className="tabular pr-0 text-right">{formatMoney(lineTotal(it))}</TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
              <dl className="tabular ml-auto mt-4 w-full max-w-xs space-y-2 text-sm">
                <div className="flex justify-between">
                  <dt className="text-muted-foreground">Subtotal</dt>
                  <dd>{formatMoney(invoice.totals.subtotalMinor)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-muted-foreground">Tax ({formatBps(invoice.taxRateBps)})</dt>
                  <dd>{formatMoney(invoice.totals.taxMinor)}</dd>
                </div>
                <div className="flex justify-between border-t border-border pt-2 font-semibold">
                  <dt>Total</dt>
                  <dd>{formatMoney(invoice.totals.totalMinor)}</dd>
                </div>
                {invoice.status === "issued" && (
                  <>
                    <div className="flex justify-between text-success">
                      <dt>Paid</dt>
                      <dd>−{formatMoney(invoice.paidMinor)}</dd>
                    </div>
                    <div className="flex justify-between text-base font-semibold">
                      <dt>Balance due</dt>
                      <dd className={invoice.balanceMinor > 0 ? "text-primary" : "text-success"}>{formatMoney(invoice.balanceMinor)}</dd>
                    </div>
                  </>
                )}
              </dl>
              {invoice.notes && <p className="mt-5 rounded-md border border-border bg-background p-3 text-sm text-muted-foreground">{invoice.notes}</p>}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div>
                <CardTitle>Payments applied</CardTitle>
                <CardDescription>Only completed payments reduce the balance</CardDescription>
              </div>
            </CardHeader>
            <CardContent className="pt-0">
              {payments.length === 0 ? (
                <EmptyState title="No payments yet" description={invoice.status === "draft" ? "Issue the invoice to start collecting." : "Record a payment or reconcile one from your bank feed."} />
              ) : (
                <ul className="divide-y divide-border">
                  {payments.map((p) => (
                    <li key={p.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3">
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium">{p.payerName}</p>
                        <p className="text-xs text-muted-foreground">
                          {formatDate(p.receivedAt)} · {METHOD_LABEL[p.method]} · {p.reference || "No reference"}
                        </p>
                      </div>
                      <PaymentStatusBadge status={p.status} />
                      <p className="tabular w-28 text-right text-sm font-medium">{formatMoney(p.amountMinor)}</p>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Customer</CardTitle>
            </CardHeader>
            <CardContent className="space-y-1 text-sm">
              {customer ? (
                <>
                  <Link href={`/customers/${customer.id}`} className="font-medium hover:text-primary">
                    {customer.name}
                  </Link>
                  <p className="text-muted-foreground">{customer.contactName}</p>
                  <p className="text-muted-foreground">{customer.email}</p>
                  <p className="text-muted-foreground">{customer.address}</p>
                </>
              ) : (
                <p className="text-muted-foreground">Unknown customer</p>
              )}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Timeline</CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="space-y-3 text-sm">
                <div className="flex justify-between">
                  <dt className="text-muted-foreground">Issued</dt>
                  <dd>{formatDate(invoice.issueDate, "long")}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-muted-foreground">Due</dt>
                  <dd>{formatDate(invoice.dueDate, "long")}</dd>
                </div>
                {invoice.status === "issued" && invoice.balanceMinor > 0 && (
                  <div className="flex justify-between">
                    <dt className="text-muted-foreground">Status</dt>
                    <dd className={invoice.daysOverdue ? "text-danger" : ""}>
                      {invoice.daysOverdue ? `${invoice.daysOverdue} days overdue` : `Due ${relativeDay(invoice.dueDate, today)}`}
                    </dd>
                  </div>
                )}
                {invoice.displayStatus === "paid" && (
                  <p className="flex items-center gap-2 text-success">
                    <CheckCircle2 className="size-4" /> Fully paid
                  </p>
                )}
              </dl>
            </CardContent>
          </Card>
        </div>
      </div>

      {canPay && <PaymentFormDialog open={payOpen} onOpenChange={setPayOpen} lockedInvoice={invoice} />}
      <ConfirmDialog
        open={issueOpen}
        onOpenChange={setIssueOpen}
        title={`Issue ${invoice.number}?`}
        description="Issued invoices count as revenue and receivables. No email is sent."
        confirmLabel="Issue invoice"
        onConfirm={async () => {
          try {
            await issueInvoice(invoice.id);
            toast({ tone: "success", title: `${invoice.number} issued` });
          } catch (err) {
            toast({ tone: "error", title: "Couldn't issue invoice", description: err instanceof Error ? err.message : undefined });
          }
        }}
      >
        <p>
          {invoice.customerName} · <span className="tabular font-medium">{formatMoney(invoice.totals.totalMinor)}</span> · due {formatDate(invoice.dueDate)}
        </p>
      </ConfirmDialog>
    </>
  );
}
