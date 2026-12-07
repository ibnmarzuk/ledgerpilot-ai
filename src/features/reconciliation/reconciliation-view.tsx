"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2, ChevronDown, CircleAlert, GitCompareArrows, ShieldCheck, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select } from "@/components/ui/form";
import { useToast } from "@/components/ui/toast";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { MatchKindBadge, METHOD_LABEL } from "@/components/shared/status-badge";
import { useReconciliation, useWorkspace } from "@/features/workspace/store";
import { formatDate } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { cn, pluralize } from "@/lib/utils";
import { manualSuggestion } from "@/services/reconciliation";
import { openInvoices } from "@/services/finance";
import type { InvoiceView, MatchSuggestion, Payment } from "@/types";

export function ReconciliationView() {
  const { state, invoiceViews, confirmMatch, confirmMatches, rejectMatch } = useWorkspace();
  const recon = useReconciliation();
  const toast = useToast();
  const [pending, setPending] = React.useState<MatchSuggestion | null>(null);
  const [bulkOpen, setBulkOpen] = React.useState(false);

  const paymentOf = (id: string) => state.payments.find((p) => p.id === id)!;
  const invoiceOf = (id: string) => invoiceViews.find((v) => v.id === id)!;

  const exact = recon.suggestions.filter((s) => s.kind === "exact" && s.canConfirm);
  const review = recon.suggestions.filter((s) => !(s.kind === "exact" && s.canConfirm));
  const decisions = state.auditLogs.filter((l) => l.entityType === "match").slice(0, 6);
  const unmatchedMinor = [...recon.suggestions.map((s) => paymentOf(s.paymentId)), ...recon.unmatched].reduce((s, p) => s + p.amountMinor, 0);

  const doReject = async (x: MatchSuggestion) => {
    try {
      await rejectMatch(x);
      toast({ tone: "info", title: "Suggestion rejected", description: "It won't be suggested again." });
    } catch (err) {
      toast({ tone: "error", title: "Couldn't reject suggestion", description: err instanceof Error ? err.message : undefined });
    }
  };

  const doConfirm = async (s: MatchSuggestion) => {
    const inv = invoiceOf(s.invoiceId);
    const pay = paymentOf(s.paymentId);
    if (await confirmMatch(s)) toast({ tone: "success", title: `Matched to ${inv.number}`, description: `${formatMoney(pay.amountMinor)} from ${pay.payerName}` });
    else toast({ tone: "error", title: "Match could not be applied", description: "The invoice or payment changed. Review the updated suggestion." });
  };

  return (
    <>
      <PageHeader
        title="Match payments"
        description="Each payment is checked against your open invoices, and every suggestion comes with its reasons. Nothing changes until you confirm it."
        actions={
          exact.length > 0 && (
            <Button variant="primary" onClick={() => setBulkOpen(true)}>
              <CheckCircle2 /> Confirm {pluralize(exact.length, "exact match", "exact matches")}
            </Button>
          )
        }
      />

      <div className="mb-6 flex items-start gap-3 rounded-lg border border-primary/20 bg-primary/[0.05] p-4 text-sm">
        <ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary" />
        <p className="text-muted-foreground">
          <span className="font-medium text-foreground">How matching works.</span> Scores come from fixed rules — invoice reference (+50), exact balance (+30), customer name (+20) — not from an AI model. AI is only ever used to read a receipt or to word an explanation, and it can never confirm a transaction.
        </p>
      </div>

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Unapplied cash" value={formatMoney(unmatchedMinor)} tone="primary" sub={`${pluralize(recon.suggestions.length + recon.unmatched.length, "payment")} in queue`} />
        <StatCard label="Exact matches" value={String(recon.suggestions.filter((s) => s.kind === "exact").length)} sub="Ready to confirm" />
        <StatCard label="Needs review" value={String(review.length)} sub="Possible or partial" />
        <StatCard label="No match found" value={String(recon.unmatched.length)} sub="Needs investigation" tone={recon.unmatched.length ? "warning" : "default"} />
      </div>

      {recon.suggestions.length === 0 && recon.unmatched.length === 0 ? (
        <Card>
          <EmptyState icon={<CheckCircle2 />} title="Everything is reconciled" description="Every completed payment is applied to an invoice. New bank-feed payments will appear here." action={<Button asChild variant="primary" size="sm"><Link href="/payments">View payments</Link></Button>} />
        </Card>
      ) : (
        <div className="space-y-8">
          {exact.length > 0 && (
            <Section title="Exact matches" description="Reference and amount agree — confirm in one click.">
              {exact.map((s) => (
                <SuggestionCard key={s.paymentId} suggestion={s} payment={paymentOf(s.paymentId)} invoice={invoiceOf(s.invoiceId)} alternatives={recon.alternatives[s.paymentId] ?? []} invoiceOf={invoiceOf} onConfirm={setPending} onReject={doReject} />
              ))}
            </Section>
          )}
          {review.length > 0 && (
            <Section title="Needs your review" description="Plausible, but not certain. Check the reasons before confirming.">
              {review.map((s) => (
                <SuggestionCard key={s.paymentId} suggestion={s} payment={paymentOf(s.paymentId)} invoice={invoiceOf(s.invoiceId)} alternatives={recon.alternatives[s.paymentId] ?? []} invoiceOf={invoiceOf} onConfirm={setPending} onReject={doReject} />
              ))}
            </Section>
          )}
          {recon.unmatched.length > 0 && (
            <Section title="No viable match" description="No rule found a plausible invoice. Link one yourself or investigate the payer.">
              {recon.unmatched.map((p) => (
                <UnmatchedCard key={p.id} payment={p} openInvoices={openInvoices(invoiceViews)} onLink={setPending} />
              ))}
            </Section>
          )}
        </div>
      )}

      {decisions.length > 0 && (
        <Card className="mt-8">
          <CardHeader>
            <div>
              <CardTitle>Recent decisions</CardTitle>
              <CardDescription>Every confirm and reject is written to the audit log</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="pt-0">
            <ul className="divide-y divide-border">
              {decisions.map((l) => (
                <li key={l.id} className="flex items-center gap-3 py-2.5 text-sm">
                  {l.action === "match.confirmed" ? <CheckCircle2 className="size-4 shrink-0 text-success" /> : <X className="size-4 shrink-0 text-muted-foreground" />}
                  <span className="min-w-0 flex-1 truncate">{l.summary}</span>
                  <span className="shrink-0 text-xs text-muted-foreground">{formatDate(l.at.slice(0, 10))}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      <ConfirmDialog
        open={!!pending}
        onOpenChange={(o) => !o && setPending(null)}
        title="Confirm this match?"
        description="This applies the payment to the invoice and changes its balance. The decision is recorded in the audit log."
        confirmLabel="Confirm match"
        onConfirm={async () => { if (pending) await doConfirm(pending); }}
      >
        {pending && <ConfirmSummary suggestion={pending} payment={paymentOf(pending.paymentId)} invoice={invoiceOf(pending.invoiceId)} />}
      </ConfirmDialog>

      <ConfirmDialog
        open={bulkOpen}
        onOpenChange={setBulkOpen}
        title={`Confirm ${pluralize(exact.length, "exact match", "exact matches")}?`}
        description="Each payment below will be applied to its invoice. You can review every pairing before confirming."
        confirmLabel={`Confirm ${exact.length}`}
        onConfirm={async () => {
          try {
            const n = await confirmMatches(exact);
            toast({ tone: "success", title: `${pluralize(n, "match", "matches")} confirmed` });
          } catch (err) {
            toast({ tone: "error", title: "Couldn't confirm matches", description: err instanceof Error ? err.message : undefined });
          }
        }}
      >
        <ul className="space-y-2">
          {exact.map((s) => {
            const p = paymentOf(s.paymentId);
            const i = invoiceOf(s.invoiceId);
            return (
              <li key={s.paymentId} className="flex items-center justify-between gap-3">
                <span className="truncate">{p.payerName} → <b>{i.number}</b></span>
                <span className="tabular shrink-0">{formatMoney(p.amountMinor)}</span>
              </li>
            );
          })}
        </ul>
      </ConfirmDialog>
    </>
  );
}

function Section({ title, description, children }: { title: string; description: string; children: React.ReactNode }) {
  return (
    <section aria-label={title}>
      <div className="mb-3">
        <h2 className="text-sm font-semibold tracking-tight">{title}</h2>
        <p className="text-xs text-muted-foreground">{description}</p>
      </div>
      <div className="space-y-4">{children}</div>
    </section>
  );
}

function ConfirmSummary({ suggestion, payment, invoice }: { suggestion: MatchSuggestion; payment: Payment; invoice: InvoiceView }) {
  const after = invoice.balanceMinor - payment.amountMinor;
  return (
    <div className="space-y-2">
      <div className="flex justify-between gap-4"><span className="text-muted-foreground">Payment</span><span className="text-right">{payment.payerName} · <b className="tabular">{formatMoney(payment.amountMinor)}</b></span></div>
      <div className="flex justify-between gap-4"><span className="text-muted-foreground">Invoice</span><span className="text-right">{invoice.number} · {invoice.customerName}</span></div>
      <div className="flex justify-between gap-4"><span className="text-muted-foreground">Balance after</span><span className={cn("tabular text-right font-medium", after === 0 ? "text-success" : "text-warning")}>{formatMoney(after)}{after === 0 ? " (fully paid)" : " (partially paid)"}</span></div>
      {suggestion.score > 0 && <div className="flex justify-between gap-4"><span className="text-muted-foreground">Rule score</span><span className="tabular">{suggestion.score}/100</span></div>}
    </div>
  );
}

function ScoreBar({ score }: { score: number }) {
  return (
    <div className="flex items-center gap-2" role="img" aria-label={`Confidence score ${score} out of 100`}>
      <div className="h-1.5 w-24 overflow-hidden rounded-full bg-surface-2">
        <div className={cn("h-full rounded-full", score >= 80 ? "bg-success" : score >= 50 ? "bg-primary" : "bg-warning")} style={{ width: `${score}%` }} />
      </div>
      <span className="tabular text-xs text-muted-foreground">{score}/100</span>
    </div>
  );
}

function SuggestionCard({
  suggestion: s,
  payment,
  invoice,
  alternatives,
  invoiceOf,
  onConfirm,
  onReject,
}: {
  suggestion: MatchSuggestion;
  payment: Payment;
  invoice: InvoiceView;
  alternatives: MatchSuggestion[];
  invoiceOf: (id: string) => InvoiceView;
  onConfirm: (s: MatchSuggestion) => void;
  onReject: (s: MatchSuggestion) => void;
}) {
  const [showAlt, setShowAlt] = React.useState(false);
  const diff = s.differenceMinor;

  return (
    <Card className={cn(s.kind === "exact" && "border-success/25")}>
      <div className="grid gap-4 p-5 lg:grid-cols-[1fr_auto_1fr] lg:items-center">
        <div className="min-w-0">
          <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">Payment received</p>
          <p className="mt-1 truncate font-medium">{payment.payerName}</p>
          <p className="tabular text-xl font-semibold text-success">{formatMoney(payment.amountMinor)}</p>
          <p className="mt-0.5 truncate text-xs text-muted-foreground">
            {formatDate(payment.receivedAt)} · {METHOD_LABEL[payment.method]} · “{payment.reference || "no reference"}”
          </p>
        </div>
        <ArrowRight className="hidden size-5 text-muted-foreground lg:block" aria-hidden />
        <div className="min-w-0">
          <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">Suggested invoice</p>
          <Link href={`/invoices/${invoice.id}`} className="mt-1 block truncate font-medium hover:text-primary">
            {invoice.number} · {invoice.customerName}
          </Link>
          <p className="tabular text-xl font-semibold">{formatMoney(invoice.balanceMinor)} <span className="text-xs font-normal text-muted-foreground">balance</span></p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Total {formatMoney(invoice.totals.totalMinor)} · due {formatDate(invoice.dueDate)}
          </p>
        </div>
      </div>

      <div className="border-t border-border bg-background/50 px-5 py-4">
        <div className="mb-3 flex flex-wrap items-center gap-3">
          <MatchKindBadge kind={s.kind} />
          <ScoreBar score={s.score} />
          {diff !== 0 && (
            <Badge tone={diff < 0 ? "warning" : "danger"}>
              {diff < 0 ? `${formatMoney(-diff)} short — partial payment` : `${formatMoney(diff)} over balance`}
            </Badge>
          )}
        </div>
        <p className="mb-1.5 text-xs font-medium text-muted-foreground">Why this match was suggested</p>
        <ul className="space-y-1.5">
          {s.signals.map((sig) => (
            <li key={sig.key + sig.label} className="flex items-start gap-2 text-[13px]">
              {sig.positive ? <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-success" /> : <CircleAlert className="mt-0.5 size-3.5 shrink-0 text-warning" />}
              <span>
                {sig.label}
                <span className={cn("tabular ml-1.5 text-[11px]", sig.positive ? "text-success/80" : "text-warning")}>
                  {sig.points > 0 ? "+" : ""}
                  {sig.points}
                </span>
              </span>
            </li>
          ))}
        </ul>
        {s.blocker && (
          <p role="alert" className="mt-3 flex items-start gap-2 rounded-md border border-danger/30 bg-danger/[0.07] p-2.5 text-xs text-danger">
            <CircleAlert className="mt-0.5 size-3.5 shrink-0" /> {s.blocker}
          </p>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-5 py-3">
        {alternatives.length > 0 ? (
          <button onClick={() => setShowAlt((v) => !v)} aria-expanded={showAlt} className="flex items-center gap-1 text-xs text-muted-foreground transition-colors hover:text-foreground">
            <ChevronDown className={cn("size-3.5 transition-transform", showAlt && "rotate-180")} />
            {pluralize(alternatives.length, "other candidate")}
          </button>
        ) : (
          <span />
        )}
        <div className="flex gap-2">
          <Button variant="ghost" size="sm" onClick={() => onReject(s)}>
            <X /> Reject
          </Button>
          <Button variant="primary" size="sm" disabled={!s.canConfirm} onClick={() => onConfirm(s)}>
            <CheckCircle2 /> Review & confirm
          </Button>
        </div>
      </div>

      {showAlt && (
        <ul className="divide-y divide-border border-t border-border bg-background/40">
          {alternatives.map((alt) => {
            const inv = invoiceOf(alt.invoiceId);
            return (
              <li key={alt.invoiceId} className="flex flex-wrap items-center gap-3 px-5 py-3 text-sm">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{inv.number} · {inv.customerName}</p>
                  <p className="text-xs text-muted-foreground">{alt.reasons.join(" · ")}</p>
                </div>
                <MatchKindBadge kind={alt.kind} />
                <span className="tabular text-xs text-muted-foreground">{alt.score}/100</span>
                <Button variant="outline" size="sm" disabled={!alt.canConfirm} onClick={() => onConfirm(alt)}>
                  Use this instead
                </Button>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

function UnmatchedCard({ payment, openInvoices: open, onLink }: { payment: Payment; openInvoices: InvoiceView[]; onLink: (s: MatchSuggestion) => void }) {
  const [invoiceId, setInvoiceId] = React.useState("");
  const chosen = open.find((v) => v.id === invoiceId);
  return (
    <Card>
      <div className="flex flex-col gap-4 p-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <GitCompareArrows className="size-4 text-danger" />
            <p className="truncate font-medium">{payment.payerName}</p>
            <Badge tone="danger">No match</Badge>
          </div>
          <p className="tabular mt-1 text-xl font-semibold text-success">{formatMoney(payment.amountMinor)}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {formatDate(payment.receivedAt)} · {METHOD_LABEL[payment.method]} · “{payment.reference || "no reference"}”{payment.narration ? ` · ${payment.narration}` : ""}
          </p>
          <p className="mt-2 text-xs text-muted-foreground">No open invoice shares this payment&apos;s reference, payer name or amount.</p>
        </div>
        <div className="flex w-full flex-col gap-2 sm:flex-row lg:w-auto">
          <Select aria-label={`Link payment from ${payment.payerName} to an invoice`} value={invoiceId} onChange={(e) => setInvoiceId(e.target.value)} className="sm:w-72">
            <option value="">Link to an invoice manually…</option>
            {open.map((v) => (
              <option key={v.id} value={v.id}>
                {v.number} · {v.customerName} · {formatMoney(v.balanceMinor)}
              </option>
            ))}
          </Select>
          <Button variant="secondary" disabled={!chosen} onClick={() => chosen && onLink(manualSuggestion(payment, chosen))}>
            Review link
          </Button>
        </div>
      </div>
    </Card>
  );
}
