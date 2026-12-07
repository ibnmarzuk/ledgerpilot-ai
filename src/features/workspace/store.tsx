"use client";

import * as React from "react";
import { createSeedState } from "@/features/demo/seed";
import { DEMO_TODAY } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { uid } from "@/lib/utils";
import { buildInvoiceViews, nextInvoiceNumber } from "@/services/finance";
import { reconcile } from "@/services/reconciliation";
import type {
  AgentRun,
  AuditLog,
  Customer,
  Invoice,
  InvoiceView,
  MatchSuggestion,
  Payment,
  ReconciliationMatch,
  WorkspaceState,
} from "@/types";
import type { CustomerInput, InvoiceInput, PaymentInput, SettingsInput } from "@/validation/schemas";

/**
 * Demo-mode workspace store.
 *
 * State lives in React and is persisted to localStorage ONLY — it never leaves the
 * browser. The action surface maps 1:1 onto the Drizzle data layer (src/db) for
 * production mode.
 *
 * Actions compute the next state synchronously from a ref (so they can return
 * values reliably) and then publish it to React.
 */

const STORAGE_KEY = "ledgerpilot.demo.v1";
const ACTOR = "Demo Operator";

interface WorkspaceContextValue {
  state: WorkspaceState;
  today: string;
  ready: boolean;
  invoiceViews: InvoiceView[];
  addCustomer: (input: CustomerInput) => Customer;
  addInvoice: (input: InvoiceInput) => Invoice;
  issueInvoice: (invoiceId: string) => void;
  addPayment: (input: PaymentInput) => Payment;
  /** Human-confirmed match: applies the payment to the invoice and writes an audit trail. */
  confirmMatch: (suggestion: MatchSuggestion) => boolean;
  confirmMatches: (suggestions: MatchSuggestion[]) => number;
  /** Human-rejected suggestion: it will not be suggested again. */
  rejectMatch: (suggestion: MatchSuggestion) => void;
  updateBusiness: (input: SettingsInput) => void;
  logAgentRun: (run: Omit<AgentRun, "id" | "at">) => void;
  resetDemo: () => void;
}

const WorkspaceContext = React.createContext<WorkspaceContextValue | null>(null);

const nowIso = () => new Date().toISOString();

function auditEntry(
  action: string,
  entityType: AuditLog["entityType"],
  entityId: string,
  summary: string,
): AuditLog {
  return { id: uid("aud"), at: nowIso(), actor: ACTOR, action, entityType, entityId, summary };
}

function isWorkspaceState(value: unknown): value is WorkspaceState {
  const v = value as Partial<WorkspaceState> | null;
  return (
    !!v &&
    typeof v === "object" &&
    Array.isArray(v.customers) &&
    Array.isArray(v.invoices) &&
    Array.isArray(v.payments) &&
    Array.isArray(v.matches) &&
    Array.isArray(v.auditLogs) &&
    Array.isArray(v.agentRuns) &&
    !!v.business
  );
}

/** Pure: apply one human-confirmed match. Returns the SAME object if it is not applicable. */
function applyConfirm(s: WorkspaceState, sug: MatchSuggestion, today: string): WorkspaceState {
  const payment = s.payments.find((p) => p.id === sug.paymentId);
  const invoice = s.invoices.find((i) => i.id === sug.invoiceId);
  // Re-validate against *current* state — never trust a stale suggestion.
  if (!payment || !invoice || payment.invoiceId || !sug.canConfirm || payment.status !== "completed") return s;
  const view = buildInvoiceViews(s, today).find((v) => v.id === invoice.id);
  if (!view || view.status !== "issued" || view.balanceMinor < payment.amountMinor) return s;

  const record: ReconciliationMatch = {
    id: uid("mat"),
    paymentId: payment.id,
    invoiceId: invoice.id,
    kind: sug.kind,
    score: sug.score,
    reasons: sug.reasons,
    decision: "confirmed",
    decidedAt: nowIso(),
    decidedBy: ACTOR,
  };
  return {
    ...s,
    payments: s.payments.map((p) =>
      p.id === payment.id ? { ...p, invoiceId: invoice.id, customerId: invoice.customerId } : p,
    ),
    matches: [record, ...s.matches],
    auditLogs: [
      auditEntry(
        "match.confirmed",
        "match",
        record.id,
        `Matched ${formatMoney(payment.amountMinor)} from ${payment.payerName} to ${invoice.number} (${sug.kind}, score ${sug.score})`,
      ),
      ...s.auditLogs,
    ],
  };
}

export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = React.useState<WorkspaceState>(() => createSeedState());
  const [ready, setReady] = React.useState(false);
  const stateRef = React.useRef(state);
  const today = DEMO_TODAY;

  const commit = React.useCallback((next: WorkspaceState) => {
    stateRef.current = next;
    setState(next);
  }, []);

  // Load persisted demo data after mount (keeps SSR and first client render identical).
  React.useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed: unknown = JSON.parse(raw);
        if (isWorkspaceState(parsed)) commit(parsed);
      }
    } catch {
      /* corrupted storage — fall back to seed */
    }
    setReady(true);
  }, [commit]);

  React.useEffect(() => {
    if (!ready) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      /* storage full or blocked — non-fatal in demo mode */
    }
  }, [state, ready]);

  const invoiceViews = React.useMemo(() => buildInvoiceViews(state, today), [state, today]);

  const addCustomer = React.useCallback(
    (input: CustomerInput): Customer => {
      const s = stateRef.current;
      const customer: Customer = { id: uid("cus"), createdAt: today, ...input };
      commit({
        ...s,
        customers: [customer, ...s.customers],
        auditLogs: [auditEntry("customer.created", "customer", customer.id, `Customer ${customer.name} added`), ...s.auditLogs],
      });
      return customer;
    },
    [commit, today],
  );

  const addInvoice = React.useCallback(
    (input: InvoiceInput): Invoice => {
      const s = stateRef.current;
      const created: Invoice = {
        id: uid("inv"),
        number: nextInvoiceNumber(s.invoices),
        customerId: input.customerId,
        status: input.status,
        issueDate: input.issueDate,
        dueDate: input.dueDate,
        taxRateBps: input.taxRateBps,
        notes: input.notes,
        createdAt: today,
        items: input.items.map((i) => ({ id: uid("itm"), ...i })),
      };
      const customerName = s.customers.find((c) => c.id === created.customerId)?.name ?? "customer";
      commit({
        ...s,
        invoices: [created, ...s.invoices],
        auditLogs: [
          auditEntry(
            created.status === "draft" ? "invoice.created" : "invoice.sent",
            "invoice",
            created.id,
            `${created.status === "draft" ? "Draft invoice" : "Invoice"} ${created.number} created for ${customerName}`,
          ),
          ...s.auditLogs,
        ],
      });
      return created;
    },
    [commit, today],
  );

  const issueInvoice = React.useCallback(
    (invoiceId: string) => {
      const s = stateRef.current;
      const inv = s.invoices.find((i) => i.id === invoiceId);
      if (!inv || inv.status !== "draft") return;
      commit({
        ...s,
        invoices: s.invoices.map((i) => (i.id === invoiceId ? { ...i, status: "issued" as const } : i)),
        auditLogs: [auditEntry("invoice.sent", "invoice", invoiceId, `${inv.number} issued`), ...s.auditLogs],
      });
    },
    [commit],
  );

  const addPayment = React.useCallback(
    (input: PaymentInput): Payment => {
      const s = stateRef.current;
      const payment: Payment = { id: uid("pay"), ...input };
      const inv = payment.invoiceId ? s.invoices.find((i) => i.id === payment.invoiceId) : undefined;
      commit({
        ...s,
        payments: [payment, ...s.payments],
        auditLogs: [
          auditEntry(
            "payment.recorded",
            "payment",
            payment.id,
            `Payment of ${formatMoney(payment.amountMinor)} from ${payment.payerName} recorded${inv ? ` against ${inv.number}` : " (unmatched)"}`,
          ),
          ...s.auditLogs,
        ],
      });
      return payment;
    },
    [commit],
  );

  const confirmMatch = React.useCallback(
    (suggestion: MatchSuggestion): boolean => {
      const s = stateRef.current;
      const next = applyConfirm(s, suggestion, today);
      if (next === s) return false;
      commit(next);
      return true;
    },
    [commit, today],
  );

  const confirmMatches = React.useCallback(
    (suggestions: MatchSuggestion[]): number => {
      let cur = stateRef.current;
      let count = 0;
      for (const sug of suggestions) {
        const next = applyConfirm(cur, sug, today);
        if (next !== cur) count++;
        cur = next;
      }
      if (count > 0) commit(cur);
      return count;
    },
    [commit, today],
  );

  const rejectMatch = React.useCallback(
    (sug: MatchSuggestion) => {
      const s = stateRef.current;
      const record: ReconciliationMatch = {
        id: uid("mat"),
        paymentId: sug.paymentId,
        invoiceId: sug.invoiceId,
        kind: sug.kind,
        score: sug.score,
        reasons: sug.reasons,
        decision: "rejected",
        decidedAt: nowIso(),
        decidedBy: ACTOR,
      };
      const inv = s.invoices.find((i) => i.id === sug.invoiceId);
      commit({
        ...s,
        matches: [record, ...s.matches],
        auditLogs: [
          auditEntry("match.rejected", "match", record.id, `Rejected suggested match to ${inv?.number ?? sug.invoiceId}`),
          ...s.auditLogs,
        ],
      });
    },
    [commit],
  );

  const updateBusiness = React.useCallback(
    (input: SettingsInput) => {
      const s = stateRef.current;
      commit({
        ...s,
        business: { ...s.business, ...input },
        auditLogs: [auditEntry("settings.updated", "settings", "business", "Business settings updated"), ...s.auditLogs],
      });
    },
    [commit],
  );

  const logAgentRun = React.useCallback(
    (run: Omit<AgentRun, "id" | "at">) => {
      const s = stateRef.current;
      commit({ ...s, agentRuns: [{ id: uid("run"), at: nowIso(), ...run }, ...s.agentRuns].slice(0, 50) });
    },
    [commit],
  );

  const resetDemo = React.useCallback(() => {
    commit(createSeedState());
  }, [commit]);

  const value = React.useMemo<WorkspaceContextValue>(
    () => ({
      state,
      today,
      ready,
      invoiceViews,
      addCustomer,
      addInvoice,
      issueInvoice,
      addPayment,
      confirmMatch,
      confirmMatches,
      rejectMatch,
      updateBusiness,
      logAgentRun,
      resetDemo,
    }),
    [state, today, ready, invoiceViews, addCustomer, addInvoice, issueInvoice, addPayment, confirmMatch, confirmMatches, rejectMatch, updateBusiness, logAgentRun, resetDemo],
  );

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

export function useWorkspace(): WorkspaceContextValue {
  const ctx = React.useContext(WorkspaceContext);
  if (!ctx) throw new Error("useWorkspace must be used inside <WorkspaceProvider>");
  return ctx;
}

/** Reconciliation result derived from current workspace state. */
export function useReconciliation() {
  const { state, invoiceViews } = useWorkspace();
  return React.useMemo(
    () => reconcile(state.payments, invoiceViews, state.customers, state.matches),
    [state.payments, state.customers, state.matches, invoiceViews],
  );
}
