import type { Metadata } from "next";
import { FinanceAgentView } from "@/features/finance-agent/finance-agent-view";

export const metadata: Metadata = { title: "Assistant" };

export default function FinanceAgentPage() {
  return <FinanceAgentView />;
}
