"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { FileText, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Select } from "@/components/ui/form";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { SearchInput } from "@/components/shared/search-input";
import { INVOICE_STATUS_LABEL, InvoiceStatusBadge } from "@/components/shared/status-badge";
import { useWorkspace } from "@/features/workspace/store";
import { formatDate } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";
import type { DisplayInvoiceStatus } from "@/types";

const STATUSES: ("all" | DisplayInvoiceStatus)[] = ["all", "draft", "pending", "partially_paid", "paid", "overdue"];

function isStatus(v: string | null): v is "all" | DisplayInvoiceStatus {
  return !!v && (STATUSES as string[]).includes(v);
}

export function InvoicesView() {
  const { invoiceViews } = useWorkspace();
  const router = useRouter();
  const params = useSearchParams();
  const urlStatus = params.get("status");
  const status = isStatus(urlStatus) ? urlStatus : "all";
  const [query, setQuery] = React.useState("");
  const [sort, setSort] = React.useState<"newest" | "due" | "amount">("newest");

  const counts = React.useMemo(() => {
    const c: Record<string, number> = { all: invoiceViews.length };
    for (const v of invoiceViews) c[v.displayStatus] = (c[v.displayStatus] ?? 0) + 1;
    return c;
  }, [invoiceViews]);

  const rows = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = invoiceViews.filter(
      (v) =>
        (status === "all" || v.displayStatus === status) &&
        (!q || v.number.toLowerCase().includes(q) || v.customerName.toLowerCase().includes(q)),
    );
    if (sort === "due") list.sort((a, b) => a.dueDate.localeCompare(b.dueDate));
    if (sort === "amount") list.sort((a, b) => b.totals.totalMinor - a.totals.totalMinor);
    return list;
  }, [invoiceViews, query, status, sort]);

  const setStatus = (s: string) => {
    const next = new URLSearchParams(params.toString());
    if (s === "all") next.delete("status");
    else next.set("status", s);
    router.replace(next.size ? `/invoices?${next}` : "/invoices", { scroll: false });
  };

  return (
    <>
      <PageHeader
        title="Invoices"
        description="Create, track and collect. Status is derived from payments and due dates — never set by hand."
        actions={
          <Button asChild variant="primary">
            <Link href="/invoices/new">
              <Plus /> New invoice
            </Link>
          </Button>
        }
      />

      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div role="tablist" aria-label="Filter by status" className="flex gap-1.5 overflow-x-auto pb-1">
          {STATUSES.map((s) => (
            <button
              key={s}
              role="tab"
              aria-selected={status === s}
              onClick={() => setStatus(s)}
              className={cn(
                "flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                status === s ? "border-primary/40 bg-primary/10 text-primary" : "border-border text-muted-foreground hover:bg-surface-2 hover:text-foreground",
              )}
            >
              {s === "all" ? "All" : INVOICE_STATUS_LABEL[s]}
              <span className="tabular opacity-70">{counts[s] ?? 0}</span>
            </button>
          ))}
        </div>
        <div className="flex gap-2">
          <SearchInput label="Search invoices" value={query} onChange={setQuery} placeholder="Search number or customer…" className="w-full lg:w-64" />
          <Select aria-label="Sort invoices" value={sort} onChange={(e) => setSort(e.target.value as typeof sort)} className="w-36">
            <option value="newest">Newest</option>
            <option value="due">Due date</option>
            <option value="amount">Amount</option>
          </Select>
        </div>
      </div>

      <Card className="overflow-hidden">
        {rows.length === 0 ? (
          <EmptyState
            icon={<FileText />}
            title="No invoices match"
            description="Try a different status or search term, or create a new invoice."
            action={
              <Button asChild variant="primary" size="sm">
                <Link href="/invoices/new">New invoice</Link>
              </Button>
            }
          />
        ) : (
          <Table>
            <THead>
              <TR className="hover:bg-transparent">
                <TH>Invoice</TH>
                <TH>Customer</TH>
                <TH className="hidden md:table-cell">Issued</TH>
                <TH>Due</TH>
                <TH>Status</TH>
                <TH className="text-right">Total</TH>
                <TH className="hidden text-right sm:table-cell">Balance</TH>
              </TR>
            </THead>
            <TBody>
              {rows.map((v) => (
                <TR key={v.id}>
                  <TD>
                    <Link href={`/invoices/${v.id}`} className="font-medium hover:text-primary focus-visible:text-primary">
                      {v.number}
                    </Link>
                  </TD>
                  <TD className="max-w-48 truncate text-muted-foreground">{v.customerName}</TD>
                  <TD className="hidden whitespace-nowrap text-muted-foreground md:table-cell">{formatDate(v.issueDate)}</TD>
                  <TD className="whitespace-nowrap text-muted-foreground">{formatDate(v.dueDate)}</TD>
                  <TD>
                    <InvoiceStatusBadge status={v.displayStatus} partial={v.paidMinor > 0} />
                  </TD>
                  <TD className="tabular text-right">{formatMoney(v.totals.totalMinor)}</TD>
                  <TD className={cn("tabular hidden text-right font-medium sm:table-cell", v.status === "issued" && v.balanceMinor > 0 ? "text-foreground" : "text-muted-foreground")}>
                    {v.status === "draft" ? "—" : formatMoney(v.balanceMinor)}
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        )}
      </Card>
    </>
  );
}
