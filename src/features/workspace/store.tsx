"use client";

import * as React from "react";
import { createSeedState } from "@/features/demo/seed";
import { DEMO_TODAY } from "@/lib/dates";
import { formatMoney, setActiveCurrency } from "@/lib/money";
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
  /** "demo": browser-only fictional data. "database": server-persisted workspace. */
  mode: "demo" | "database";
  /** Database mode only: whether Reset-to-demo is allowed (never for real accounts). */
  canReset: boolean;
  /** Set when a signed-in user's workspace could not be loaded. We never fall back to demo data then. */
  loadError: string | null;
  invoiceViews: InvoiceView[];
  /**
   * Actions are async. In database mode they are validated and applied on the server and the
   * returned snapshot replaces local state; a rejected action throws an Error with a user-safe message.
   */
  addCustomer: (input: CustomerInput) => Promise<Customer>;
  addInvoice: (input: InvoiceInput) => Promise<Invoice>;
  issueInvoice: (invoiceId: string) => Promise<void>;
  addPayment: (input: PaymentInput) => Promise<Payment>;
  /** Human-confirmed match: applies the payment to the invoice and writes an audit trail. */
  confirmMatch: (suggestion: MatchSuggestion) => Promise<boolean>;
  confirmMatches: (suggestions: MatchSuggestion[]) => Promise<number>;
  /** Human-rejected suggestion: it will not be suggested again. */
  rejectMatch: (suggestion: MatchSuggestion) => Promise<void>;
  updateBusiness: (input: SettingsInput) => Promise<void>;
  logAgentRun: (run: Omit<AgentRun, "id" | "at">) => Promise<void>;
  resetDemo: () => Promise<void>;
  /** Signed-in accounts only: fill an empty workspace with fictional sample data, or remove it again. */
  loadSample: () => Promise<void>;
  clearSample: () => Promise<void>;
}

interface RemoteResponse {
  ok: boolean;
  id?: string;
  count?: number;
  today: string;
  canReset?: boolean;
  state: WorkspaceState;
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
  const [mode, setMode] = React.useState<"demo" | "database">("demo");
  const [canReset, setCanReset] = React.useState(true);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [today, setToday] = React.useState(DEMO_TODAY);
  const modeRef = React.useRef<"demo" | "database">("demo");
  const todayRef = React.useRef(DEMO_TODAY);
  const stateRef = React.useRef(state);
  // Idempotent: keeps money formatting in step with the workspace's currency on every render.
  setActiveCurrency(state.business.currency);

  const commit = React.useCallback((next: WorkspaceState) => {
    stateRef.current = next;
    setState(next);
  }, []);

  // Load persisted demo data after mount (keeps SSR and first client render identical).
  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      let mustUseDb = false; // signed-in account: demo data is never an acceptable substitute
      // 1) Server-persisted workspace, when the deployment has persistence enabled.
      try {
        const status = await fetch("/api/status", { cache: "no-store" });
        const caps = status.ok ? ((await status.json()) as { persistence?: boolean; auth?: boolean; signedIn?: boolean }) : null;
        // With accounts enabled only a signed-in user gets the database; signed-out visitors keep the demo.
        const useDb = Boolean(caps?.persistence && (!caps.auth || caps.signedIn));
        mustUseDb = Boolean(caps?.auth && caps.signedIn);
        const res = useDb ? await fetch("/api/workspace", { cache: "no-store" }) : null;
        if (res?.ok) {
          const data = (await res.json()) as { today: string; canReset?: boolean; state: WorkspaceState };
          if (!cancelled && isWorkspaceState(data.state)) {
            modeRef.current = "database";
            todayRef.current = data.today;
            setMode("database");
            setCanReset(Boolean(data.canReset));
            setToday(data.today);
            commit(data.state);
            setReady(true);
            return;
          }
        }
        if (mustUseDb && !cancelled) {
          const body = res ? ((await res.json().catch(() => ({}))) as { error?: string }) : {};
          setLoadError(body.error ?? "We couldn't load your workspace.");
          setReady(true);
          return;
        }
      } catch {
        if (mustUseDb && !cancelled) {
          setLoadError("We couldn't reach the server. Check your connection and try again.");
          setReady(true);
          return;
        }
        /* offline or no API — fall through to browser-only mode */
      }
      if (cancelled) return;
      // 2) Browser-only demo workspace.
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
    })();
    return () => {
      cancelled = true;
    };
  }, [commit]);

  // Demo mode only: database mode never writes the workspace to the browser.
  React.useEffect(() => {
    if (!ready || mode !== "demo") return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      /* storage full or blocked — non-fatal in demo mode */
    }
  }, [state, ready, mode]);

  const invoiceViews = React.useMemo(() => buildInvoiceViews(state, today), [state, today]);

  /** POST one validated action; on success the server's fresh snapshot becomes the local state. */
  const remote = React.useCallback(
    async (body: Record<string, unknown>): Promise<RemoteResponse> => {
      let res: Response;
      try {
        res = await fetch("/api/workspace", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body),
        });
      } catch {
        throw new Error("Couldn't reach the server. Check your connection and try again.");
      }
      const data = (await res.json().catch(() => ({}))) as Partial<RemoteResponse> & { error?: string };
      if (!res.ok || !data.state) throw new Error(data.error ?? "The server rejected this change.");
      if (typeof data.canReset === "boolean") setCanReset(data.canReset);
      todayRef.current = data.today ?? todayRef.current;
      setToday(todayRef.current);
      commit(data.state);
      return data as RemoteResponse;
    },
    [commit],
  );

  const isRemote = () => modeRef.current === "database";
  const todayNow = () => todayRef.current;

  const addCustomer = React.useCallback(
    async (input: CustomerInput): Promise<Customer> => {
      if (isRemote()) {
        const r = await remote({ action: "addCustomer", input });
        return r.state.customers.find((c) => c.id === r.id)!;
      }
      const s = stateRef.current;
      const customer: Customer = { id: uid("cus"), createdAt: todayNow(), ...input };
      commit({
        ...s,
        customers: [customer, ...s.customers],
        auditLogs: [auditEntry("customer.created", "customer", customer.id, `Customer ${customer.name} added`), ...s.auditLogs],
      });
      return customer;
    },
    [commit, remote],
  );

  const addInvoice = React.useCallback(
    async (input: InvoiceInput): Promise<Invoice> => {
      if (isRemote()) {
        const r = await remote({ action: "addInvoice", input });
        return r.state.invoices.find((i) => i.id === r.id)!;
      }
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
        createdAt: todayNow(),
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
    [commit, remote],
  );

  const issueInvoice = React.useCallback(
    async (invoiceId: string): Promise<void> => {
      if (isRemote()) {
        await remote({ action: "issueInvoice", invoiceId });
        return;
      }
      const s = stateRef.current;
      const inv = s.invoices.find((i) => i.id === invoiceId);
      if (!inv || inv.status !== "draft") return;
      commit({
        ...s,
        invoices: s.invoices.map((i) => (i.id === invoiceId ? { ...i, status: "issued" as const } : i)),
        auditLogs: [auditEntry("invoice.sent", "invoice", invoiceId, `${inv.number} issued`), ...s.auditLogs],
      });
    },
    [commit, remote],
  );

  const addPayment = React.useCallback(
    async (input: PaymentInput): Promise<Payment> => {
      if (isRemote()) {
        const r = await remote({ action: "addPayment", input });
        return r.state.payments.find((p) => p.id === r.id)!;
      }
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
    [commit, remote],
  );

  const confirmMatches = React.useCallback(
    async (suggestions: MatchSuggestion[]): Promise<number> => {
      if (suggestions.length === 0) return 0;
      if (isRemote()) {
        // The server re-scores every pair from fresh data; only the pair identity is sent.
        const r = await remote({
          action: "confirmMatches",
          pairs: suggestions.map((x) => ({ paymentId: x.paymentId, invoiceId: x.invoiceId })),
        });
        return r.count ?? 0;
      }
      let cur = stateRef.current;
      let count = 0;
      for (const sug of suggestions) {
        const next = applyConfirm(cur, sug, todayNow());
        if (next !== cur) count++;
        cur = next;
      }
      if (count > 0) commit(cur);
      return count;
    },
    [commit, remote],
  );

  const confirmMatch = React.useCallback(
    async (suggestion: MatchSuggestion): Promise<boolean> => {
      try {
        return (await confirmMatches([suggestion])) > 0;
      } catch (e) {
        if (isRemote()) return false; // stale/invalid on the server — caller shows "no longer valid"
        throw e;
      }
    },
    [confirmMatches],
  );

  const rejectMatch = React.useCallback(
    async (sug: MatchSuggestion): Promise<void> => {
      if (isRemote()) {
        await remote({ action: "rejectMatch", paymentId: sug.paymentId, invoiceId: sug.invoiceId });
        return;
      }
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
    [commit, remote],
  );

  const updateBusiness = React.useCallback(
    async (input: SettingsInput): Promise<void> => {
      if (isRemote()) {
        await remote({ action: "updateBusiness", input });
        return;
      }
      const s = stateRef.current;
      if (input.currency !== s.business.currency && (s.invoices.length > 0 || s.payments.length > 0)) {
        throw new Error("The currency can't be changed once you have invoices or payments.");
      }
      commit({
        ...s,
        business: { ...s.business, ...input },
        auditLogs: [auditEntry("settings.updated", "settings", "business", "Business settings updated"), ...s.auditLogs],
      });
    },
    [commit, remote],
  );

  const logAgentRun = React.useCallback(
    async (run: Omit<AgentRun, "id" | "at">): Promise<void> => {
      if (isRemote()) {
        try {
          await remote({ action: "logAgentRun", run });
        } catch {
          /* history is best-effort; never block the answer */
        }
        return;
      }
      const s = stateRef.current;
      commit({ ...s, agentRuns: [{ id: uid("run"), at: nowIso(), ...run }, ...s.agentRuns].slice(0, 50) });
    },
    [commit, remote],
  );

  const resetDemo = React.useCallback(async (): Promise<void> => {
    if (isRemote()) {
      await remote({ action: "resetDemo" });
      return;
    }
    commit(createSeedState());
  }, [commit, remote]);

  const loadSample = React.useCallback(async (): Promise<void> => {
    if (!isRemote()) throw new Error("Sample data is available in your account.");
    await remote({ action: "loadSample" });
  }, [remote]);

  const clearSample = React.useCallback(async (): Promise<void> => {
    if (!isRemote()) throw new Error("Sample data is available in your account.");
    await remote({ action: "clearSample" });
  }, [remote]);

  const value = React.useMemo<WorkspaceContextValue>(
    () => ({
      state,
      today,
      ready,
      mode,
      canReset,
      loadError,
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
      loadSample,
      clearSample,
    }),
    [state, today, ready, mode, canReset, loadError, invoiceViews, addCustomer, addInvoice, issueInvoice, addPayment, confirmMatch, confirmMatches, rejectMatch, updateBusiness, logAgentRun, resetDemo, loadSample, clearSample],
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
