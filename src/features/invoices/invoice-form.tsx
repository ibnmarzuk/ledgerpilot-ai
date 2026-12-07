"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Plus, Trash2, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { useToast } from "@/components/ui/toast";
import { PageHeader } from "@/components/shared/page-header";
import { CustomerFormDialog } from "@/features/customers/customer-form-dialog";
import { useWorkspace } from "@/features/workspace/store";
import { addDays } from "@/lib/dates";
import { formatBps, formatMoney, parseMoneyToMinor } from "@/lib/money";
import { uid } from "@/lib/utils";
import { computeTotals, lineTotal } from "@/services/finance";
import { fieldErrors, invoiceSchema } from "@/validation/schemas";

interface DraftItem {
  key: string;
  description: string;
  quantity: string;
  price: string;
}

const blankItem = (): DraftItem => ({ key: uid("row"), description: "", quantity: "1", price: "" });

export function InvoiceForm({ initialCustomerId }: { initialCustomerId?: string }) {
  const router = useRouter();
  const toast = useToast();
  const { state, today, addInvoice, mode } = useWorkspace();

  const [customerId, setCustomerId] = React.useState(initialCustomerId ?? "");
  const [issueDate, setIssueDate] = React.useState(today);
  const [dueDate, setDueDate] = React.useState(addDays(today, state.business.paymentTermsDays));
  const [dueTouched, setDueTouched] = React.useState(false);
  const [taxPercent, setTaxPercent] = React.useState(String(state.business.defaultTaxBps / 100));
  const [notes, setNotes] = React.useState("");
  const [items, setItems] = React.useState<DraftItem[]>([blankItem()]);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [customerDialog, setCustomerDialog] = React.useState(false);

  const taxBps = React.useMemo(() => {
    const n = Number(taxPercent);
    return Number.isFinite(n) && n >= 0 && n <= 100 ? Math.round(n * 100) : 0;
  }, [taxPercent]);

  const parsedItems = items.map((i) => ({
    description: i.description,
    quantity: Number(i.quantity),
    unitPriceMinor: parseMoneyToMinor(i.price) ?? 0,
  }));
  const totals = computeTotals(
    parsedItems.map((i) => ({ quantity: Number.isInteger(i.quantity) && i.quantity > 0 ? i.quantity : 0, unitPriceMinor: i.unitPriceMinor })),
    taxBps,
  );

  const updateItem = (key: string, patch: Partial<DraftItem>) => setItems((cur) => cur.map((i) => (i.key === key ? { ...i, ...patch } : i)));

  const [saving, setSaving] = React.useState(false);

  const submit = (status: "draft" | "issued") => async (e: React.SyntheticEvent) => {
    e.preventDefault();
    const itemErrors: Record<string, string> = {};
    items.forEach((it, idx) => {
      if (it.price.trim() === "" || parseMoneyToMinor(it.price) === null) itemErrors[`items.${idx}.unitPriceMinor`] = "Enter a valid amount, e.g. 1250.00";
    });
    const taxNum = Number(taxPercent);
    if (!Number.isFinite(taxNum) || taxNum < 0 || taxNum > 100) itemErrors.taxRateBps = "Tax must be between 0 and 100%";

    const result = invoiceSchema.safeParse({ customerId, issueDate, dueDate, taxRateBps: taxBps, notes, status, items: parsedItems });
    if (!result.success || Object.keys(itemErrors).length) {
      setErrors({ ...(result.success ? {} : fieldErrors(result.error)), ...itemErrors });
      toast({ tone: "error", title: "Check the highlighted fields" });
      return;
    }
    if (saving) return;
    setSaving(true);
    try {
      const inv = await addInvoice(result.data);
      toast({ tone: "success", title: `${inv.number} ${status === "draft" ? "saved as draft" : "created"}`, description: formatMoney(computeTotals(inv.items, inv.taxRateBps).totalMinor) });
      router.push(`/invoices/${inv.id}`);
    } catch (err) {
      toast({ tone: "error", title: "Couldn't save invoice", description: err instanceof Error ? err.message : undefined });
      setSaving(false);
    }
  };

  return (
    <>
      <PageHeader title="New invoice" description="Totals are calculated in integer cents so they always add up." back={{ href: "/invoices", label: "All invoices" }} />
      <form onSubmit={submit("issued")} noValidate className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Customer & dates</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <Field label="Customer" htmlFor="customer" error={errors.customerId}>
                  <div className="flex gap-2">
                    <Select id="customer" value={customerId} onChange={(e) => setCustomerId(e.target.value)} aria-invalid={!!errors.customerId} aria-describedby={errors.customerId ? "customer-error" : undefined}>
                      <option value="">Select a customer…</option>
                      {state.customers.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </Select>
                    <Button type="button" variant="outline" onClick={() => setCustomerDialog(true)} aria-label="Add new customer" className="shrink-0">
                      <UserPlus /> <span className="hidden sm:inline">New</span>
                    </Button>
                  </div>
                </Field>
              </div>
              <Field label="Issue date" htmlFor="issue" error={errors.issueDate}>
                <Input
                  id="issue"
                  type="date"
                  value={issueDate}
                  onChange={(e) => {
                    setIssueDate(e.target.value);
                    if (!dueTouched && e.target.value) setDueDate(addDays(e.target.value, state.business.paymentTermsDays));
                  }}
                  aria-invalid={!!errors.issueDate}
                />
              </Field>
              <Field label="Due date" htmlFor="due" error={errors.dueDate} hint={`Default terms: ${state.business.paymentTermsDays} days`}>
                <Input id="due" type="date" value={dueDate} onChange={(e) => { setDueDate(e.target.value); setDueTouched(true); }} aria-invalid={!!errors.dueDate} />
              </Field>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Line items</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {errors.items && <p role="alert" className="text-xs text-danger">{errors.items}</p>}
              <div className="hidden grid-cols-[1fr_72px_120px_110px_36px] gap-2 px-1 text-[11px] font-medium uppercase tracking-wider text-muted-foreground sm:grid">
                <span>Description</span>
                <span>Qty</span>
                <span>Unit price</span>
                <span className="text-right">Amount</span>
                <span />
              </div>
              {items.map((it, idx) => (
                <div key={it.key} className="grid grid-cols-2 gap-2 rounded-md border border-border/70 p-3 sm:grid-cols-[1fr_72px_120px_110px_36px] sm:border-0 sm:p-0">
                  <div className="col-span-2 sm:col-span-1">
                    <Input aria-label={`Item ${idx + 1} description`} placeholder="Description" value={it.description} onChange={(e) => updateItem(it.key, { description: e.target.value })} aria-invalid={!!errors[`items.${idx}.description`]} />
                    {errors[`items.${idx}.description`] && <p role="alert" className="mt-1 text-[11px] text-danger">{errors[`items.${idx}.description`]}</p>}
                  </div>
                  <div>
                    <Input aria-label={`Item ${idx + 1} quantity`} inputMode="numeric" value={it.quantity} onChange={(e) => updateItem(it.key, { quantity: e.target.value })} aria-invalid={!!errors[`items.${idx}.quantity`]} />
                    {errors[`items.${idx}.quantity`] && <p role="alert" className="mt-1 text-[11px] text-danger">{errors[`items.${idx}.quantity`]}</p>}
                  </div>
                  <div>
                    <Input aria-label={`Item ${idx + 1} unit price`} inputMode="decimal" placeholder="0.00" value={it.price} onChange={(e) => updateItem(it.key, { price: e.target.value })} aria-invalid={!!errors[`items.${idx}.unitPriceMinor`]} />
                    {errors[`items.${idx}.unitPriceMinor`] && <p role="alert" className="mt-1 text-[11px] text-danger">{errors[`items.${idx}.unitPriceMinor`]}</p>}
                  </div>
                  <p className="tabular flex h-9 items-center justify-end text-sm">
                    {formatMoney(Number.isInteger(parsedItems[idx]!.quantity) && parsedItems[idx]!.quantity > 0 ? lineTotal(parsedItems[idx]!) : 0)}
                  </p>
                  <Button type="button" variant="ghost" size="icon" aria-label={`Remove item ${idx + 1}`} disabled={items.length === 1} onClick={() => setItems((cur) => cur.filter((i) => i.key !== it.key))}>
                    <Trash2 />
                  </Button>
                </div>
              ))}
              <Button type="button" variant="outline" size="sm" onClick={() => setItems((cur) => [...cur, blankItem()])}>
                <Plus /> Add line item
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Notes</CardTitle>
            </CardHeader>
            <CardContent>
              <Textarea aria-label="Invoice notes" placeholder="Payment instructions, thank-you message…" value={notes} onChange={(e) => setNotes(e.target.value)} />
            </CardContent>
          </Card>
        </div>

        <aside className="lg:sticky lg:top-20 lg:self-start">
          <Card>
            <CardHeader>
              <CardTitle>Summary</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <Field label="Tax rate (%)" htmlFor="tax" error={errors.taxRateBps}>
                <Input id="tax" inputMode="decimal" value={taxPercent} onChange={(e) => setTaxPercent(e.target.value)} aria-invalid={!!errors.taxRateBps} />
              </Field>
              <dl className="tabular space-y-2 border-t border-border pt-3 text-sm">
                <div className="flex justify-between">
                  <dt className="text-muted-foreground">Subtotal</dt>
                  <dd>{formatMoney(totals.subtotalMinor)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-muted-foreground">Tax ({formatBps(taxBps)})</dt>
                  <dd>{formatMoney(totals.taxMinor)}</dd>
                </div>
                <div className="flex justify-between border-t border-border pt-3 text-base font-semibold">
                  <dt>Total</dt>
                  <dd className="text-primary">{formatMoney(totals.totalMinor)}</dd>
                </div>
              </dl>
              <div className="flex flex-col gap-2 pt-2">
                <Button type="submit" variant="primary" size="lg" disabled={saving}>
                  {saving ? "Saving…" : "Create & issue invoice"}
                </Button>
                <Button type="button" variant="secondary" disabled={saving} onClick={submit("draft")}>
                  Save as draft
                </Button>
                <Button asChild variant="ghost">
                  <Link href="/invoices">Cancel</Link>
                </Button>
              </div>
              <p className="text-[11px] text-muted-foreground">
                {mode === "database" ? "Saved to your workspace database. No email is sent." : "Demo mode: invoices are stored in this browser only. No email is sent."}
              </p>
            </CardContent>
          </Card>
        </aside>
      </form>

      <CustomerFormDialog open={customerDialog} onOpenChange={setCustomerDialog} onCreated={(c) => setCustomerId(c.id)} />
    </>
  );
}
