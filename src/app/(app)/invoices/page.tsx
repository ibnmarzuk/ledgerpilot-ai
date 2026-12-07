import type { Metadata } from "next";
import { Suspense } from "react";
import { InvoicesView } from "@/features/invoices/invoices-view";

export const metadata: Metadata = { title: "Invoices" };

export default function InvoicesPage() {
  return (
    <Suspense fallback={null}>
      <InvoicesView />
    </Suspense>
  );
}
