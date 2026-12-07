"use client";

import * as React from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Field, Input, Textarea } from "@/components/ui/form";
import { useToast } from "@/components/ui/toast";
import { useWorkspace } from "@/features/workspace/store";
import type { Customer } from "@/types";
import { customerSchema, fieldErrors } from "@/validation/schemas";

const empty = { name: "", contactName: "", email: "", phone: "", address: "", notes: "" };

export function CustomerFormDialog({
  open,
  onOpenChange,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  onCreated?: (c: Customer) => void;
}) {
  const { addCustomer } = useWorkspace();
  const toast = useToast();
  const [values, setValues] = React.useState(empty);
  const [errors, setErrors] = React.useState<Record<string, string>>({});

  React.useEffect(() => {
    if (open) {
      setValues(empty);
      setErrors({});
    }
  }, [open]);

  const set = (k: keyof typeof empty) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setValues((v) => ({ ...v, [k]: e.target.value }));

  const [saving, setSaving] = React.useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    const parsed = customerSchema.safeParse(values);
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error));
      return;
    }
    setSaving(true);
    try {
      const customer = await addCustomer(parsed.data);
      toast({ tone: "success", title: "Customer added", description: customer.name });
      onCreated?.(customer);
      onOpenChange(false);
    } catch (err) {
      toast({ tone: "error", title: "Couldn't save customer", description: err instanceof Error ? err.message : undefined });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="New customer" description="Add a customer to invoice and track payments against.">
        <form onSubmit={submit} noValidate className="space-y-4">
          <Field label="Company / customer name" htmlFor="c-name" error={errors.name}>
            <Input id="c-name" value={values.name} onChange={set("name")} aria-invalid={!!errors.name} autoFocus />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Contact person" htmlFor="c-contact" error={errors.contactName}>
              <Input id="c-contact" value={values.contactName} onChange={set("contactName")} />
            </Field>
            <Field label="Phone" htmlFor="c-phone" error={errors.phone}>
              <Input id="c-phone" type="tel" value={values.phone} onChange={set("phone")} />
            </Field>
          </div>
          <Field label="Email" htmlFor="c-email" error={errors.email}>
            <Input id="c-email" type="email" value={values.email} onChange={set("email")} aria-invalid={!!errors.email} />
          </Field>
          <Field label="Address" htmlFor="c-address" error={errors.address}>
            <Input id="c-address" value={values.address} onChange={set("address")} />
          </Field>
          <Field label="Notes" htmlFor="c-notes" error={errors.notes}>
            <Textarea id="c-notes" value={values.notes} onChange={set("notes")} />
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              Add customer
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
