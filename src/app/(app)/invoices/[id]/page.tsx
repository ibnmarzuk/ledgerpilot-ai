import type { Metadata } from "next";
import { InvoiceDetail } from "@/features/invoices/invoice-detail";

export const metadata: Metadata = { title: "Invoice" };

export default function InvoicePage() {
  return <InvoiceDetail />;
}
