"use client";

import * as React from "react";
import { CheckCircle2, Circle, Cpu, Database, Download, KeyRound, RotateCcw } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, Input } from "@/components/ui/form";
import { useToast } from "@/components/ui/toast";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { PageHeader } from "@/components/shared/page-header";
import { useWorkspace } from "@/features/workspace/store";
import { downloadFile } from "@/lib/csv";
import { formatDate } from "@/lib/dates";
import { useCapabilities } from "@/lib/use-capabilities";
import { fieldErrors, settingsSchema } from "@/validation/schemas";

export function SettingsView() {
  const { state, updateBusiness, resetDemo, clearSample, mode, canReset } = useWorkspace();
  const hasSample = mode === "database" && state.auditLogs.some((l) => l.action === "sample.loaded");
  const [clearOpen, setClearOpen] = React.useState(false);
  const { caps, loading } = useCapabilities();
  const toast = useToast();
  const b = state.business;

  const [values, setValues] = React.useState({ name: b.name, email: b.email, tax: String(b.defaultTaxBps / 100), terms: String(b.paymentTermsDays) });
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [resetOpen, setResetOpen] = React.useState(false);

  React.useEffect(() => {
    setValues({ name: b.name, email: b.email, tax: String(b.defaultTaxBps / 100), terms: String(b.paymentTermsDays) });
  }, [b.name, b.email, b.defaultTaxBps, b.paymentTermsDays]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const taxNum = Number(values.tax);
    const termsNum = Number(values.terms);
    const parsed = settingsSchema.safeParse({
      name: values.name,
      email: values.email,
      defaultTaxBps: Number.isFinite(taxNum) ? Math.round(taxNum * 100) : -1,
      paymentTermsDays: Number.isInteger(termsNum) ? termsNum : -1,
    });
    if (!parsed.success) {
      const raw = fieldErrors(parsed.error);
      setErrors({ name: raw.name ?? "", email: raw.email ?? "", tax: raw.defaultTaxBps ? "Enter a rate between 0 and 100" : "", terms: raw.paymentTermsDays ? "Enter whole days, 0–365" : "" });
      return;
    }
    setErrors({});
    try {
      await updateBusiness(parsed.data);
      toast({ tone: "success", title: "Settings saved" });
    } catch (err) {
      toast({ tone: "error", title: "Couldn't save settings", description: err instanceof Error ? err.message : undefined });
    }
  };

  const integrations = [
    { icon: Database, name: "Neon PostgreSQL", on: caps?.database, env: "DATABASE_URL", offText: "Demo mode — data lives in this browser only.", onText: !caps?.persistence ? "Connected, but writes are off: enable Clerk, or set ALLOW_UNAUTHENTICATED_DB=true for a single shared workspace." : caps.auth && !caps.signedIn ? "Connected — sign in to save your own workspace. Signed out, you are using the browser-only demo." : "Connected — workspace data is saved to the database." },
    { icon: Cpu, name: "AI (Gemini)", on: caps?.ai, env: "GEMINI_API_KEY", offText: "Not configured — the assistant gives plain, built-in answers and receipt reading is off.", onText: `Connected (${caps?.model}). Used for wording and receipt extraction only.` },
    { icon: KeyRound, name: "Clerk authentication", on: caps?.auth, env: "CLERK_SECRET_KEY", offText: "Not configured — the app uses a single demo operator.", onText: caps?.signedIn ? "Keys detected. You are signed in." : "Keys detected. Sign-in is available." },
  ];

  return (
    <>
      <PageHeader title="Settings" description="Your business details and connected services." />

      <div className="grid gap-6 xl:grid-cols-[1fr_380px]">
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Business profile</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={save} noValidate className="grid gap-4 sm:grid-cols-2">
                <Field label="Business name" htmlFor="s-name" error={errors.name} className="sm:col-span-2">
                  <Input id="s-name" value={values.name} onChange={(e) => setValues({ ...values, name: e.target.value })} aria-invalid={!!errors.name} />
                </Field>
                <Field label="Billing email" htmlFor="s-email" error={errors.email} className="sm:col-span-2">
                  <Input id="s-email" type="email" value={values.email} onChange={(e) => setValues({ ...values, email: e.target.value })} aria-invalid={!!errors.email} />
                </Field>
                <Field label="Default tax rate (%)" htmlFor="s-tax" error={errors.tax}>
                  <Input id="s-tax" inputMode="decimal" value={values.tax} onChange={(e) => setValues({ ...values, tax: e.target.value })} aria-invalid={!!errors.tax} />
                </Field>
                <Field label="Payment terms (days)" htmlFor="s-terms" error={errors.terms}>
                  <Input id="s-terms" inputMode="numeric" value={values.terms} onChange={(e) => setValues({ ...values, terms: e.target.value })} aria-invalid={!!errors.terms} />
                </Field>
                <Field label="Currency" htmlFor="s-cur" hint="Single-currency in this version.">
                  <Input id="s-cur" value={b.currency} disabled />
                </Field>
                <div className="flex items-end justify-end sm:col-span-2">
                  <Button type="submit" variant="primary">Save changes</Button>
                </div>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div>
                <CardTitle>Audit log</CardTitle>
                <CardDescription>Every consequential action is recorded</CardDescription>
              </div>
            </CardHeader>
            <CardContent className="pt-0">
              <ul className="divide-y divide-border">
                {state.auditLogs.slice(0, 12).map((l) => (
                  <li key={l.id} className="flex items-start gap-3 py-2.5 text-sm">
                    <Badge tone="neutral" className="mt-0.5 shrink-0 font-mono">{l.action}</Badge>
                    <span className="min-w-0 flex-1">{l.summary}</span>
                    <span className="shrink-0 text-xs text-muted-foreground">{formatDate(l.at.slice(0, 10))}</span>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Integrations</CardTitle>
                <CardDescription>Detected from server environment. Secrets never reach the browser.</CardDescription>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              {integrations.map((i) => (
                <div key={i.name} className="flex gap-3">
                  <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-md bg-surface-2 text-muted-foreground"><i.icon className="size-4" /></span>
                  <div className="min-w-0">
                    <p className="flex items-center gap-2 text-sm font-medium">
                      {i.name}
                      {loading ? <Badge>Checking…</Badge> : i.on ? <Badge tone="success"><CheckCircle2 className="size-3" /> Connected</Badge> : <Badge tone="warning"><Circle className="size-3" /> Off</Badge>}
                    </p>
                    <p className="mt-0.5 text-xs text-muted-foreground">{i.on ? i.onText : i.offText}</p>
                    {!i.on && <p className="mt-1 font-mono text-[11px] text-muted-foreground/70">{i.env}</p>}
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div>
                <CardTitle>{mode === "database" ? "Workspace data" : "Demo data"}</CardTitle>
                <CardDescription>{mode === "database" ? "Stored in your PostgreSQL database" : "Stored only in this browser (localStorage)"}</CardDescription>
              </div>
            </CardHeader>
            <CardContent className="flex flex-col gap-2">
              <Button variant="outline" onClick={() => downloadFile("ledgerpilot-workspace.json", JSON.stringify(state, null, 2), "application/json")}>
                <Download /> Export workspace JSON
              </Button>
              {hasSample && (
                <Button variant="danger" onClick={() => setClearOpen(true)}>
                  <RotateCcw /> Remove sample data
                </Button>
              )}
              {(mode === "demo" || canReset) && (
                <Button variant="danger" onClick={() => setResetOpen(true)}>
                  <RotateCcw /> Reset to seeded demo data
                </Button>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      <ConfirmDialog
        open={clearOpen}
        onOpenChange={setClearOpen}
        title="Remove sample data?"
        description="This deletes every customer, invoice, payment, decision and history entry in this workspace, including anything you added after loading the sample. It cannot be undone."
        confirmLabel="Remove everything"
        onConfirm={async () => {
          try {
            await clearSample();
            toast({ tone: "info", title: "Sample data removed" });
          } catch (err) {
            toast({ tone: "error", title: "Couldn't remove it", description: err instanceof Error ? err.message : undefined });
          }
        }}
      />

      <ConfirmDialog
        open={resetOpen}
        onOpenChange={setResetOpen}
        title="Reset demo data?"
        description={mode === "database" ? "All workspace data in the database will be deleted and replaced with the original seeded demo data. This cannot be undone." : "All invoices, customers, payments and decisions you created in this browser will be replaced with the original seeded data."}
        confirmLabel="Reset data"
        onConfirm={async () => {
          try {
            await resetDemo();
            toast({ tone: "info", title: "Demo data reset" });
          } catch (err) {
            toast({ tone: "error", title: "Couldn't reset", description: err instanceof Error ? err.message : undefined });
          }
        }}
      />
    </>
  );
}
