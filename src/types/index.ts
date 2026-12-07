/** Domain types shared by services, store and UI. Amounts are integer minor units. */

export type DisplayInvoiceStatus = "draft" | "pending" | "partially_paid" | "paid" | "overdue";
export type StoredInvoiceStatus = "draft" | "issued";

export interface Business {
  name: string;
  currency: string;
  defaultTaxBps: number;
  paymentTermsDays: number;
  email: string;
}

export interface Customer {
  id: string;
  name: string;
  contactName: string;
  email: string;
  phone: string;
  address: string;
  notes: string;
  createdAt: string; // ISO date
}

export interface InvoiceItem {
  id: string;
  description: string;
  quantity: number; // whole units
  unitPriceMinor: number;
}

export interface Invoice {
  id: string;
  number: string; // INV-1001
  customerId: string;
  status: StoredInvoiceStatus;
  issueDate: string;
  dueDate: string;
  taxRateBps: number;
  items: InvoiceItem[];
  notes: string;
  createdAt: string;
}

export type PaymentMethod = "bank_transfer" | "card" | "cash" | "cheque" | "wallet";
export type PaymentStatus = "completed" | "pending" | "failed";
export type PaymentSource = "manual" | "receipt" | "bank_feed";

export interface Payment {
  id: string;
  reference: string; // reference supplied by the payer / bank
  payerName: string;
  customerId: string | null;
  invoiceId: string | null; // set once the payment is applied to an invoice
  amountMinor: number;
  method: PaymentMethod;
  status: PaymentStatus;
  receivedAt: string;
  source: PaymentSource;
  narration: string;
  documentName?: string;
}

export type MatchKind = "exact" | "possible" | "partial";
export type MatchDecision = "confirmed" | "rejected";

export interface MatchSignal {
  key: "reference" | "amount" | "customer" | "date" | "partial";
  label: string; // human-readable explanation
  points: number;
  positive: boolean;
}

export interface MatchSuggestion {
  paymentId: string;
  invoiceId: string;
  kind: MatchKind;
  score: number; // 0-100
  signals: MatchSignal[];
  reasons: string[];
  /** payment amount - invoice balance. Negative = partial, positive = overpayment. */
  differenceMinor: number;
  canConfirm: boolean;
  blocker?: string;
}

/** A recorded human decision on a suggestion. */
export interface ReconciliationMatch {
  id: string;
  paymentId: string;
  invoiceId: string;
  kind: MatchKind;
  score: number;
  reasons: string[];
  decision: MatchDecision;
  decidedAt: string;
  decidedBy: string;
}

export interface AuditLog {
  id: string;
  at: string; // ISO timestamp
  actor: string;
  action: string; // e.g. "invoice.created"
  entityType: "invoice" | "customer" | "payment" | "match" | "agent" | "settings";
  entityId: string;
  summary: string;
}

export interface AgentRun {
  id: string;
  at: string;
  question: string;
  intent: string;
  mode: "demo" | "gemini";
  answer: string;
}

export interface WorkspaceState {
  business: Business;
  customers: Customer[];
  invoices: Invoice[];
  payments: Payment[];
  matches: ReconciliationMatch[];
  auditLogs: AuditLog[];
  agentRuns: AgentRun[];
}

export interface InvoiceTotals {
  subtotalMinor: number;
  taxMinor: number;
  totalMinor: number;
}

export interface InvoiceView extends Invoice {
  customerName: string;
  totals: InvoiceTotals;
  paidMinor: number;
  balanceMinor: number;
  displayStatus: DisplayInvoiceStatus;
  daysOverdue: number;
}
