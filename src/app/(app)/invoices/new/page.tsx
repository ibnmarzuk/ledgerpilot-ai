import type { Metadata } from "next";
import { Suspense } from "react";
import { NewInvoiceClient } from "@/features/invoices/new-invoice-client";

export const metadata: Metadata = { title: "New invoice" };

export default function NewInvoicePage() {
  return (
    <Suspense fallback={null}>
      <NewInvoiceClient />
    </Suspense>
  );
}
