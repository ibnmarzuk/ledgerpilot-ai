"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowUp, Bot, CheckCircle2, FlaskConical, Info, Loader2, ShieldCheck, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useToast } from "@/components/ui/toast";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { PageHeader } from "@/components/shared/page-header";
import { useReconciliation, useWorkspace } from "@/features/workspace/store";
import { formatMoney } from "@/lib/money";
import { useCapabilities } from "@/lib/use-capabilities";
import { cn, pluralize, uid } from "@/lib/utils";
import { answerQuestion, SUGGESTED_QUESTIONS, type AgentAction, type AgentAnswer } from "@/services/agent";

interface Turn {
  id: string;
  question: string;
  answer: AgentAnswer;
  narration: { state: "none" | "loading" | "done" | "failed"; text?: string; model?: string | null };
  actionDone?: number;
}

const toneDot = { danger: "bg-danger", warning: "bg-warning", success: "bg-success", info: "bg-info" } as const;

export function FinanceAgentView() {
  const { state, invoiceViews, today, logAgentRun, confirmMatches } = useWorkspace();
  const recon = useReconciliation();
  const { caps } = useCapabilities();
  const toast = useToast();

  const [turns, setTurns] = React.useState<Turn[]>([]);
  const [input, setInput] = React.useState("");
  const [confirm, setConfirm] = React.useState<{ turnId: string; action: AgentAction } | null>(null);
  const endRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [turns]);

  const aiOn = !!caps?.ai;

  async function ask(question: string) {
    const q = question.trim();
    if (!q) return;
    setInput("");
    const answer = answerQuestion(q, { state, views: invoiceViews, recon, today });
    const id = uid("turn");
    setTurns((t) => [...t, { id, question: q, answer, narration: { state: aiOn ? "loading" : "none" } }]);
    logAgentRun({ question: q, intent: answer.intent, mode: "demo", answer: answer.summary });

    if (!aiOn || answer.intent === "unknown") {
      if (aiOn) setTurns((t) => t.map((x) => (x.id === id ? { ...x, narration: { state: "none" } } : x)));
      return;
    }
    try {
      const res = await fetch("/api/agent", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ question: q, intent: answer.intent, facts: answer.facts }),
      });
      const data = (await res.json()) as { mode: string; text: string | null; model: string | null };
      setTurns((t) =>
        t.map((x) =>
          x.id === id
            ? { ...x, narration: data.text ? { state: "done", text: data.text, model: data.model } : { state: "failed" } }
            : x,
        ),
      );
    } catch {
      setTurns((t) => t.map((x) => (x.id === id ? { ...x, narration: { state: "failed" } } : x)));
    }
  }

  const empty = turns.length === 0;

  return (
    <>
      <PageHeader title="Finance Agent" description="Ask about your receivables, revenue and reconciliation. Answers are computed from your actual data." />

      <div className="mb-4 flex flex-wrap items-center gap-3 rounded-lg border border-border bg-surface px-4 py-3 text-xs">
        {aiOn ? (
          <>
            <Badge tone="primary" dot>Gemini connected</Badge>
            <span className="text-muted-foreground">
              Numbers come from your data. {caps?.model} only re-words them — it cannot read, change, confirm or create anything.
            </span>
          </>
        ) : (
          <>
            <Badge tone="warning"><FlaskConical className="size-3" /> Demo mode — no AI model</Badge>
            <span className="text-muted-foreground">
              No <code className="font-mono text-foreground/80">GEMINI_API_KEY</code> is configured, so <b className="text-foreground">no external model is called</b>. Every answer below is computed by deterministic rules on your workspace data.
            </span>
          </>
        )}
      </div>

      <Card className="flex min-h-[560px] flex-col overflow-hidden">
        <div className="flex-1 space-y-6 overflow-y-auto p-4 sm:p-6" aria-live="polite">
          {empty ? (
            <div className="mx-auto flex max-w-xl flex-col items-center py-8 text-center">
              <div className="mb-4 flex size-12 items-center justify-center rounded-xl bg-primary/10 text-primary shadow-glow">
                <Bot className="size-6" />
              </div>
              <h2 className="text-lg font-semibold tracking-tight">What do you want to know?</h2>
              <p className="mt-1 text-sm text-muted-foreground">Pick a question or type your own. I only answer from data in this workspace.</p>
              <div className="mt-6 flex flex-wrap justify-center gap-2">
                {SUGGESTED_QUESTIONS.map((q) => (
                  <button key={q} onClick={() => ask(q)} className="rounded-full border border-border bg-background px-3.5 py-2 text-[13px] text-foreground/90 transition-colors hover:border-primary/40 hover:bg-primary/[0.06] hover:text-primary">
                    {q}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            turns.map((t) => (
              <div key={t.id} className="space-y-3 animate-fade-up">
                <div className="flex justify-end">
                  <p className="max-w-[85%] rounded-2xl rounded-br-sm bg-surface-2 px-4 py-2.5 text-sm">{t.question}</p>
                </div>
                <div className="flex gap-3">
                  <span className="mt-1 flex size-7 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                    <Bot className="size-4" />
                  </span>
                  <div className="min-w-0 flex-1 space-y-3">
                    <div>
                      <p className="text-sm font-semibold">{t.answer.title}</p>
                      <p className="mt-1 text-sm text-foreground/90">{t.answer.summary}</p>
                    </div>

                    {t.narration.state === "loading" && (
                      <p className="flex items-center gap-2 text-xs text-muted-foreground"><Loader2 className="size-3.5 animate-spin" /> Asking Gemini to phrase this…</p>
                    )}
                    {t.narration.state === "done" && (
                      <div className="rounded-md border border-primary/20 bg-primary/[0.05] p-3 text-sm">
                        <p className="mb-1 flex items-center gap-1.5 text-[11px] font-medium text-primary"><Sparkles className="size-3" /> Narrated by {t.narration.model} · numbers verified from your data below</p>
                        {t.narration.text}
                      </div>
                    )}
                    {t.narration.state === "failed" && (
                      <p className="flex items-center gap-1.5 text-xs text-muted-foreground"><Info className="size-3.5" /> The AI model was unavailable. Showing the computed answer only.</p>
                    )}

                    {t.answer.rows.length > 0 && (
                      <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-background">
                        {t.answer.rows.map((r, i) => {
                          const body = (
                            <>
                              <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", toneDot[r.tone ?? "info"])} />
                              <span className="min-w-0 flex-1">
                                <span className="block truncate text-sm font-medium">{r.label}</span>
                                <span className="block text-xs text-muted-foreground">{r.detail}</span>
                              </span>
                              {r.amountMinor !== undefined && <span className="tabular shrink-0 text-sm font-medium">{formatMoney(r.amountMinor)}</span>}
                            </>
                          );
                          return (
                            <li key={i}>
                              {r.href ? (
                                <Link href={r.href} className="flex items-start gap-3 px-4 py-3 transition-colors hover:bg-surface-2/60">{body}</Link>
                              ) : (
                                <div className="flex items-start gap-3 px-4 py-3">{body}</div>
                              )}
                            </li>
                          );
                        })}
                      </ul>
                    )}

                    {t.answer.action && t.actionDone === undefined && (
                      <div className="flex flex-col gap-3 rounded-lg border border-warning/30 bg-warning/[0.06] p-3.5 sm:flex-row sm:items-center sm:justify-between">
                        <p className="flex items-start gap-2 text-xs text-muted-foreground">
                          <ShieldCheck className="mt-0.5 size-4 shrink-0 text-warning" />
                          <span><b className="text-foreground">Suggested action — needs your approval.</b> {t.answer.action.description}</span>
                        </p>
                        <Button variant="primary" size="sm" onClick={() => setConfirm({ turnId: t.id, action: t.answer.action! })}>
                          {t.answer.action.label}
                        </Button>
                      </div>
                    )}
                    {t.actionDone !== undefined && (
                      <p className="flex items-center gap-2 text-sm text-success"><CheckCircle2 className="size-4" /> You confirmed {pluralize(t.actionDone, "match", "matches")}. Recorded in the audit log.</p>
                    )}

                    <p className="text-[11px] text-muted-foreground">
                      {t.narration.state === "done" ? "Data computed by LedgerPilot rules; wording by Gemini." : "Computed by LedgerPilot rules from workspace data. No AI model was used."}
                    </p>
                  </div>
                </div>
              </div>
            ))
          )}
          <div ref={endRef} />
        </div>

        <div className="border-t border-border bg-background/60 p-3 sm:p-4">
          {!empty && (
            <div className="mb-3 flex gap-2 overflow-x-auto pb-1">
              {SUGGESTED_QUESTIONS.map((q) => (
                <button key={q} onClick={() => ask(q)} className="shrink-0 rounded-full border border-border px-3 py-1.5 text-xs text-muted-foreground transition-colors hover:border-primary/40 hover:text-primary">
                  {q}
                </button>
              ))}
            </div>
          )}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              ask(input);
            }}
            className="flex items-center gap-2"
          >
            <label htmlFor="agent-input" className="sr-only">Ask the Finance Agent</label>
            <input
              id="agent-input"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              maxLength={500}
              placeholder="Ask about overdue invoices, revenue, unmatched payments…"
              className="h-11 flex-1 rounded-lg border border-border bg-surface px-4 text-sm placeholder:text-muted-foreground/60 focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
            />
            <Button type="submit" variant="primary" size="icon" className="size-11" aria-label="Send question" disabled={!input.trim()}>
              <ArrowUp />
            </Button>
          </form>
        </div>
      </Card>

      <ConfirmDialog
        open={!!confirm}
        onOpenChange={(o) => !o && setConfirm(null)}
        title={confirm?.action.label ?? "Confirm"}
        description="The Finance Agent cannot do this on its own. You are approving each pairing below."
        confirmLabel="Yes, confirm"
        onConfirm={async () => {
          if (!confirm) return;
          try {
            const n = await confirmMatches(confirm.action.suggestions);
            setTurns((t) => t.map((x) => (x.id === confirm.turnId ? { ...x, actionDone: n } : x)));
            toast({ tone: "success", title: `${pluralize(n, "match", "matches")} confirmed` });
          } catch (err) {
            toast({ tone: "error", title: "Couldn't confirm matches", description: err instanceof Error ? err.message : undefined });
          }
        }}
      >
        <ul className="space-y-2">
          {confirm?.action.suggestions.map((s) => {
            const p = state.payments.find((x) => x.id === s.paymentId);
            const inv = invoiceViews.find((x) => x.id === s.invoiceId);
            return (
              <li key={s.paymentId} className="flex items-center justify-between gap-3">
                <span className="truncate">{p?.payerName} → <b>{inv?.number}</b></span>
                <span className="tabular shrink-0">{p ? formatMoney(p.amountMinor) : ""}</span>
              </li>
            );
          })}
        </ul>
      </ConfirmDialog>
    </>
  );
}
