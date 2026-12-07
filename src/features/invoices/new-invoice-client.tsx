"use client";

import { useSearchParams } from "next/navigation";
import { InvoiceForm } from "@/features/invoices/invoice-form";

export function NewInvoiceClient() {
  const customer = useSearchParams().get("customer") ?? undefined;
  return <InvoiceForm initialCustomerId={customer} />;
}
