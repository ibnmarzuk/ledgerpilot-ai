import type { Metadata } from "next";
import { FinanceAgentView } from "@/features/finance-agent/finance-agent-view";

export const metadata: Metadata = { title: "Finance Agent" };

export default function FinanceAgentPage() {
  return <FinanceAgentView />;
}
