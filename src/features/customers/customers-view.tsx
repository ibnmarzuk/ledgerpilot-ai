"use client";

import * as React from "react";
import Link from "next/link";
import { Plus, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Select } from "@/components/ui/form";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { SearchInput } from "@/components/shared/search-input";
import { CustomerFormDialog } from "@/features/customers/customer-form-dialog";
import { useWorkspace } from "@/features/workspace/store";
import { formatDate } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { cn, initials } from "@/lib/utils";
import { customerSummaries } from "@/services/finance";

export function CustomersView() {
  const { state, today } = useWorkspace();
  const [query, setQuery] = React.useState("");
  const [sort, setSort] = React.useState<"name" | "outstanding" | "billed">("outstanding");
  const [open, setOpen] = React.useState(false);

  const rows = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = customerSummaries(state, today).filter(
      (s) =>
        !q ||
        s.customer.name.toLowerCase().includes(q) ||
        s.customer.contactName.toLowerCase().includes(q) ||
        s.customer.email.toLowerCase().includes(q),
    );
    if (sort === "name") list.sort((a, b) => a.customer.name.localeCompare(b.customer.name));
    if (sort === "outstanding") list.sort((a, b) => b.outstandingMinor - a.outstandingMinor);
    if (sort === "billed") list.sort((a, b) => b.billedMinor - a.billedMinor);
    return list;
  }, [state, today, query, sort]);

  return (
    <>
      <PageHeader
        title="Customers"
        description="Everyone you invoice, with what they owe at a glance."
        actions={
          <Button variant="primary" onClick={() => setOpen(true)}>
            <Plus /> New customer
          </Button>
        }
      />

      <div className="mb-4 flex flex-col gap-3 sm:flex-row">
        <SearchInput label="Search customers" value={query} onChange={setQuery} placeholder="Search name, contact or email…" className="sm:w-80" />
        <Select aria-label="Sort customers" value={sort} onChange={(e) => setSort(e.target.value as typeof sort)} className="sm:w-48">
          <option value="outstanding">Highest outstanding</option>
          <option value="billed">Most billed</option>
          <option value="name">Name A–Z</option>
        </Select>
      </div>

      <Card className="overflow-hidden">
        {rows.length === 0 ? (
          <EmptyState icon={<Users />} title="No customers found" description="Try a different search, or add a new customer." />
        ) : (
          <Table>
            <THead>
              <TR className="hover:bg-transparent">
                <TH>Customer</TH>
                <TH className="hidden md:table-cell">Contact</TH>
                <TH className="hidden text-right sm:table-cell">Invoices</TH>
                <TH className="hidden text-right lg:table-cell">Billed</TH>
                <TH className="text-right">Outstanding</TH>
                <TH className="hidden text-right lg:table-cell">Last activity</TH>
              </TR>
            </THead>
            <TBody>
              {rows.map((s) => (
                <TR key={s.customer.id}>
                  <TD>
                    <Link href={`/customers/${s.customer.id}`} className="group flex items-center gap-3">
                      <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-surface-2 text-[11px] font-semibold text-primary">{initials(s.customer.name)}</span>
                      <span className="min-w-0">
                        <span className="block truncate font-medium group-hover:text-primary">{s.customer.name}</span>
                        <span className="block truncate text-xs text-muted-foreground md:hidden">{s.customer.contactName}</span>
                      </span>
                    </Link>
                  </TD>
                  <TD className="hidden text-muted-foreground md:table-cell">
                    <span className="block">{s.customer.contactName}</span>
                    <span className="block text-xs">{s.customer.email}</span>
                  </TD>
                  <TD className="tabular hidden text-right text-muted-foreground sm:table-cell">{s.invoiceCount}</TD>
                  <TD className="tabular hidden text-right text-muted-foreground lg:table-cell">{formatMoney(s.billedMinor)}</TD>
                  <TD className="tabular text-right">
                    <span className={cn("font-medium", s.overdueMinor > 0 ? "text-danger" : s.outstandingMinor > 0 ? "text-foreground" : "text-muted-foreground")}>{formatMoney(s.outstandingMinor)}</span>
                    {s.overdueMinor > 0 && <span className="block text-[11px] text-danger/80">{formatMoney(s.overdueMinor)} overdue</span>}
                  </TD>
                  <TD className="hidden whitespace-nowrap text-right text-muted-foreground lg:table-cell">{s.lastActivity ? formatDate(s.lastActivity) : "—"}</TD>
                </TR>
              ))}
            </TBody>
          </Table>
        )}
      </Card>

      <CustomerFormDialog open={open} onOpenChange={setOpen} />
    </>
  );
}
