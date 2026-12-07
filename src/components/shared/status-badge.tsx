import { Badge } from "@/components/ui/badge";
import type { DisplayInvoiceStatus, MatchKind, PaymentMethod, PaymentStatus } from "@/types";

const INVOICE: Record<DisplayInvoiceStatus, { label: string; tone: "neutral" | "info" | "warning" | "success" | "danger" }> = {
  draft: { label: "Draft", tone: "neutral" },
  pending: { label: "Pending", tone: "info" },
  partially_paid: { label: "Partially paid", tone: "warning" },
  paid: { label: "Paid", tone: "success" },
  overdue: { label: "Overdue", tone: "danger" },
};

export const INVOICE_STATUS_LABEL = Object.fromEntries(
  Object.entries(INVOICE).map(([k, v]) => [k, v.label]),
) as Record<DisplayInvoiceStatus, string>;

export function InvoiceStatusBadge({ status, partial }: { status: DisplayInvoiceStatus; partial?: boolean }) {
  const s = INVOICE[status];
  return (
    <span className="inline-flex items-center gap-1.5">
      <Badge tone={s.tone} dot>
        {s.label}
      </Badge>
      {partial && status === "overdue" && <Badge tone="warning">Part-paid</Badge>}
    </span>
  );
}

const PAYMENT_STATUS: Record<PaymentStatus, { label: string; tone: "success" | "warning" | "danger" }> = {
  completed: { label: "Completed", tone: "success" },
  pending: { label: "Pending", tone: "warning" },
  failed: { label: "Failed", tone: "danger" },
};

export function PaymentStatusBadge({ status }: { status: PaymentStatus }) {
  const s = PAYMENT_STATUS[status];
  return (
    <Badge tone={s.tone} dot>
      {s.label}
    </Badge>
  );
}

export function ReconBadge({ applied }: { applied: boolean }) {
  return applied ? (
    <Badge tone="primary" dot>
      Matched
    </Badge>
  ) : (
    <Badge tone="warning" dot>
      Unmatched
    </Badge>
  );
}

export const METHOD_LABEL: Record<PaymentMethod, string> = {
  bank_transfer: "Bank transfer",
  card: "Card",
  cash: "Cash",
  cheque: "Cheque",
  wallet: "Wallet",
};

export function MatchKindBadge({ kind }: { kind: MatchKind }) {
  if (kind === "exact") return <Badge tone="success" dot>Exact match</Badge>;
  if (kind === "partial") return <Badge tone="warning" dot>Partial payment</Badge>;
  return <Badge tone="info" dot>Possible match</Badge>;
}
