"use client";

import * as React from "react";
import { Loader2, Sparkles, Upload } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { useToast } from "@/components/ui/toast";
import { METHOD_LABEL } from "@/components/shared/status-badge";
import { useWorkspace } from "@/features/workspace/store";
import { formatMoney, minorToInput, parseMoneyToMinor } from "@/lib/money";
import { openInvoices } from "@/services/finance";
import type { InvoiceView, PaymentMethod } from "@/types";
import { fieldErrors, paymentSchema, type ExtractedReceipt } from "@/validation/schemas";

interface Values {
  payerName: string;
  amount: string;
  method: PaymentMethod;
  status: "completed" | "pending" | "failed";
  receivedAt: string;
  reference: string;
  narration: string;
  invoiceId: string;
}

type Notice = { tone: "info" | "success" | "error"; text: string } | null;

export function PaymentFormDialog({
  open,
  onOpenChange,
  lockedInvoice,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  /** When set, the payment is recorded directly against this invoice. */
  lockedInvoice?: InvoiceView;
}) {
  const { invoiceViews, state, today, addPayment } = useWorkspace();
  const toast = useToast();
  const open$ = React.useMemo(() => openInvoices(invoiceViews), [invoiceViews]);

  const blank = React.useCallback(
    (): Values => ({
      payerName: lockedInvoice?.customerName ?? "",
      amount: lockedInvoice ? minorToInput(lockedInvoice.balanceMinor) : "",
      method: "bank_transfer",
      status: "completed",
      receivedAt: today,
      reference: lockedInvoice?.number ?? "",
      narration: "",
      invoiceId: lockedInvoice?.id ?? "",
    }),
    [lockedInvoice, today],
  );

  const [values, setValues] = React.useState<Values>(blank);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [notice, setNotice] = React.useState<Notice>(null);
  const [extracting, setExtracting] = React.useState(false);
  const [source, setSource] = React.useState<"manual" | "receipt">("manual");
  const [fileName, setFileName] = React.useState<string | undefined>();

  React.useEffect(() => {
    if (open) {
      setValues(blank());
      setErrors({});
      setNotice(null);
      setSource("manual");
      setFileName(undefined);
    }
  }, [open, blank]);

  const set = (k: keyof Values) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setValues((v) => ({ ...v, [k]: e.target.value }));

  const linked = open$.find((v) => v.id === values.invoiceId) ?? (lockedInvoice && lockedInvoice.id === values.invoiceId ? lockedInvoice : undefined);

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setFileName(file.name);
    setExtracting(true);
    setNotice(null);
    try {
      const body = new FormData();
      body.set("file", file);
      const res = await fetch("/api/extract-receipt", { method: "POST", body });
      const data = (await res.json()) as { mode?: string; extracted?: ExtractedReceipt | null; message?: string; error?: string };
      if (data.extracted) {
        const x = data.extracted;
        setValues((v) => ({
          ...v,
          payerName: x.payerName ?? v.payerName,
          amount: x.amount != null ? String(x.amount.toFixed(2)) : v.amount,
          receivedAt: x.date && /^\d{4}-\d{2}-\d{2}$/.test(x.date) ? x.date : v.receivedAt,
          reference: x.reference ?? v.reference,
          method: (["bank_transfer", "card", "cash", "cheque", "wallet"] as const).find((m) => m === x.paymentMethod) ?? v.method,
        }));
        setSource("receipt");
        setNotice({ tone: "success", text: data.message ?? "Draft extracted by AI — review every field before saving." });
      } else {
        setNotice({ tone: data.mode === "unavailable" ? "info" : "error", text: data.message ?? data.error ?? "Could not read the receipt. Enter the details manually." });
      }
    } catch {
      setNotice({ tone: "error", text: "Upload failed. Enter the details manually." });
    } finally {
      setExtracting(false);
    }
  }

  const [saving, setSaving] = React.useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const amountMinor = parseMoneyToMinor(values.amount);
    const next: Record<string, string> = {};
    if (amountMinor === null) next.amountMinor = "Enter a valid amount, e.g. 1250.00";
    const parsed = paymentSchema.safeParse({
      payerName: values.payerName,
      reference: values.reference,
      amountMinor: amountMinor ?? 0,
      method: values.method,
      status: values.status,
      receivedAt: values.receivedAt,
      narration: values.narration,
      customerId: linked?.customerId ?? null,
      invoiceId: values.invoiceId || null,
      source,
    });
    if (!parsed.success) Object.assign(next, fieldErrors(parsed.error));
    if (amountMinor !== null && linked && amountMinor > linked.balanceMinor) {
      next.amountMinor = `Exceeds the ${formatMoney(linked.balanceMinor)} balance on ${linked.number}. Leave the invoice unlinked to reconcile it manually.`;
    }
    if (Object.keys(next).length || !parsed.success) {
      setErrors(next);
      return;
    }
    if (saving) return;
    setSaving(true);
    try {
      const p = await addPayment(parsed.data);
      toast({
        tone: "success",
        title: `Payment of ${formatMoney(p.amountMinor)} recorded`,
        description: p.invoiceId ? `Applied to ${linked?.number}` : "Unmatched — review it in Reconciliation",
      });
      onOpenChange(false);
    } catch (err) {
      toast({ tone: "error", title: "Couldn't record payment", description: err instanceof Error ? err.message : undefined });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="Record payment" description={lockedInvoice ? `Against ${lockedInvoice.number} · balance ${formatMoney(lockedInvoice.balanceMinor)}` : "Add a payment. Leave the invoice blank to send it to reconciliation."}>
        <form onSubmit={submit} noValidate className="space-y-4">
          <div className="rounded-md border border-dashed border-border bg-background p-3">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0 text-xs text-muted-foreground">
                <p className="flex items-center gap-1.5 font-medium text-foreground">
                  <Sparkles className="size-3.5 text-primary" /> Upload a receipt
                  <Badge tone="neutral">optional</Badge>
                </p>
                <p className="mt-0.5">{fileName ? fileName : "PNG, JPEG, WebP or PDF up to 4 MB. AI extracts a draft; you confirm every field."}</p>
              </div>
              <label className="shrink-0">
                <input type="file" accept="image/png,image/jpeg,image/webp,application/pdf" className="sr-only peer" onChange={onFile} disabled={extracting} />
                <span className="inline-flex h-8 cursor-pointer items-center gap-2 rounded-md border border-border px-3 text-[13px] font-medium transition-colors hover:bg-surface-2 peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-primary peer-disabled:opacity-50">
                  {extracting ? <Loader2 className="size-4 animate-spin" /> : <Upload className="size-4" />}
                  {extracting ? "Reading…" : "Choose file"}
                </span>
              </label>
            </div>
            {notice && (
              <p role="status" className={`mt-2 text-xs ${notice.tone === "error" ? "text-danger" : notice.tone === "success" ? "text-success" : "text-muted-foreground"}`}>
                {notice.text}
              </p>
            )}
          </div>

          <Field label="Payer name" htmlFor="p-payer" error={errors.payerName}>
            <Input id="p-payer" value={values.payerName} onChange={set("payerName")} aria-invalid={!!errors.payerName} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Amount" htmlFor="p-amount" error={errors.amountMinor}>
              <Input id="p-amount" inputMode="decimal" placeholder="0.00" value={values.amount} onChange={set("amount")} aria-invalid={!!errors.amountMinor} />
            </Field>
            <Field label="Date received" htmlFor="p-date" error={errors.receivedAt}>
              <Input id="p-date" type="date" value={values.receivedAt} onChange={set("receivedAt")} />
            </Field>
            <Field label="Method" htmlFor="p-method">
              <Select id="p-method" value={values.method} onChange={set("method")}>
                {(Object.keys(METHOD_LABEL) as PaymentMethod[]).map((m) => (
                  <option key={m} value={m}>
                    {METHOD_LABEL[m]}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Status" htmlFor="p-status" hint="Only completed payments reduce invoice balances.">
              <Select id="p-status" value={values.status} onChange={set("status")}>
                <option value="completed">Completed</option>
                <option value="pending">Pending</option>
                <option value="failed">Failed</option>
              </Select>
            </Field>
          </div>
          <Field label="Reference" htmlFor="p-ref" error={errors.reference} hint="The reference the payer used — INV numbers help auto-matching.">
            <Input id="p-ref" value={values.reference} onChange={set("reference")} />
          </Field>
          {!lockedInvoice && (
            <Field label="Apply to invoice" htmlFor="p-inv">
              <Select id="p-inv" value={values.invoiceId} onChange={set("invoiceId")}>
                <option value="">Leave unmatched (reconcile later)</option>
                {open$.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.number} · {v.customerName} · {formatMoney(v.balanceMinor)} due
                  </option>
                ))}
              </Select>
            </Field>
          )}
          <Field label="Notes" htmlFor="p-notes" error={errors.narration}>
            <Textarea id="p-notes" value={values.narration} onChange={set("narration")} />
          </Field>
          <div className="flex items-center justify-between gap-3 pt-2">
            <p className="text-[11px] text-muted-foreground">{state.customers.length} customers · demo data</p>
            <div className="flex gap-2">
              <Button variant="ghost" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary">
                Record payment
              </Button>
            </div>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
