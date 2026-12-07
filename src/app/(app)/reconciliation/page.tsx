import type { Metadata } from "next";
import { ReconciliationView } from "@/features/reconciliation/reconciliation-view";

export const metadata: Metadata = { title: "Match payments" };

export default function ReconciliationPage() {
  return <ReconciliationView />;
}
