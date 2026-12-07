import Link from "next/link";
import {
  ArrowRight,
  Bot,
  CheckCircle2,
  FileText,
  GitCompareArrows,
  ReceiptText,
  ShieldCheck,
  Users,
  Wallet,
} from "lucide-react";
import { Logo } from "@/components/layout/logo";
import { Button } from "@/components/ui/button";
import { siteConfig } from "@/config/site";
import { AuthControls } from "@/components/layout/auth-controls";
import { authConfigured } from "@/server/session";

const features = [
  { icon: FileText, title: "Invoices that track themselves", body: "Draft, pending, partially paid, paid, overdue — derived from real payments and due dates, never set by hand." },
  { icon: ReceiptText, title: "Receipts to data", body: "Upload a payment receipt and AI extracts a draft. You review every field before anything is saved." },
  { icon: GitCompareArrows, title: "Explainable reconciliation", body: "Fixed rules compare references, amounts and payer names, then show exactly why a match was suggested." },
  { icon: Wallet, title: "Partial payments, handled", body: "Spot short payments and discrepancies, and keep an exact outstanding balance per invoice and customer." },
  { icon: Users, title: "Customer balances", body: "Every customer's invoice history, payments and what they owe, in one profile." },
  { icon: Bot, title: "A Finance Agent you can trust", body: "Ask what needs attention today. Answers come from your actual data — and it can only propose actions, never take them." },
];

const rules = [
  ["Invoice reference found", "+50"],
  ["Amount equals the open balance", "+30"],
  ["Payer matches the customer", "+20"],
];

export default function LandingPage() {
  return (
    <div className="min-h-screen overflow-x-clip">
      <header className="sticky top-0 z-20 border-b border-border/60 bg-background/70 backdrop-blur-xl">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-5">
          <Logo />
          <nav aria-label="Primary" className="flex items-center gap-1 sm:gap-2">
            <a href="#features" className="hidden rounded-md px-3 py-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground sm:block">Features</a>
            <a href="#trust" className="hidden rounded-md px-3 py-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground sm:block">How it works</a>
            <Button asChild variant="primary" size="sm">
              <Link href="/dashboard">Open live demo</Link>
            </Button>
            {authConfigured() && <AuthControls />}
          </nav>
        </div>
      </header>

      <main>
        {/* Hero */}
        <section className="mx-auto max-w-6xl px-5 pb-16 pt-16 sm:pt-24">
          <div className="mx-auto max-w-3xl text-center">
            <span className="inline-flex items-center gap-2 rounded-full border border-primary/25 bg-primary/[0.07] px-3 py-1 text-xs font-medium text-primary animate-fade-up">
              <span className="size-1.5 rounded-full bg-primary animate-pulse-dot" /> AI-assisted financial operations
            </span>
            <h1 className="mt-6 text-balance text-4xl font-semibold leading-[1.05] tracking-tight animate-fade-up sm:text-6xl" style={{ animationDelay: "60ms" }}>
              Know where your money is.
              <br />
              <span className="text-primary">Know what needs attention.</span>
            </h1>
            <p className="mx-auto mt-6 max-w-2xl text-balance text-base leading-relaxed text-muted-foreground animate-fade-up sm:text-lg" style={{ animationDelay: "120ms" }}>
              LedgerPilot helps small businesses, freelancers and agencies turn invoices and payment receipts into a clear financial position — matching every payment to the right invoice, and explaining why.
            </p>
            <div className="mt-8 flex flex-col items-center justify-center gap-3 animate-fade-up sm:flex-row" style={{ animationDelay: "180ms" }}>
              <Button asChild variant="primary" size="lg">
                <Link href="/dashboard">
                  Try the live demo <ArrowRight />
                </Link>
              </Button>
              <Button asChild variant="outline" size="lg">
                <Link href="/reconciliation">See reconciliation</Link>
              </Button>
            </div>
            <p className="mt-4 text-xs text-muted-foreground">{authConfigured() ? "Try it without an account, or sign in to save your own books" : "No sign-up needed · Fictional demo data stored only in your browser"}</p>
          </div>

          {/* Product preview */}
          <div className="relative mx-auto mt-14 max-w-4xl animate-fade-up" style={{ animationDelay: "260ms" }} aria-label="Preview of a reconciliation match">
            <div aria-hidden className="absolute -inset-x-8 -top-8 bottom-0 -z-10 rounded-[2rem] bg-primary/[0.06] blur-3xl" />
            <div className="overflow-hidden rounded-xl border border-border bg-surface shadow-glow">
              <div className="flex items-center gap-2 border-b border-border px-4 py-3">
                <span className="size-2.5 rounded-full bg-border" />
                <span className="size-2.5 rounded-full bg-border" />
                <span className="size-2.5 rounded-full bg-border" />
                <span className="ml-3 text-xs text-muted-foreground">Reconciliation · demo data</span>
              </div>
              <div className="grid gap-4 p-5 sm:grid-cols-[1fr_auto_1fr] sm:items-center">
                <div>
                  <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">Payment received</p>
                  <p className="mt-1 font-medium">Brightside Dental Group</p>
                  <p className="tabular text-2xl font-semibold text-success">$4,730.00</p>
                  <p className="text-xs text-muted-foreground">“INV-1010 SEO audit + reporting”</p>
                </div>
                <ArrowRight aria-hidden className="mx-auto hidden size-5 text-muted-foreground sm:block" />
                <div>
                  <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">Suggested invoice</p>
                  <p className="mt-1 font-medium">INV-1010 · Brightside Dental Group</p>
                  <p className="tabular text-2xl font-semibold">$4,730.00 <span className="text-xs font-normal text-muted-foreground">balance</span></p>
                  <p className="text-xs text-muted-foreground">Due Nov 17</p>
                </div>
              </div>
              <div className="border-t border-border bg-background/50 p-5">
                <div className="mb-3 flex items-center gap-3">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-success/30 bg-success/10 px-2.5 py-0.5 text-[11px] font-medium text-success">
                    <span className="size-1.5 rounded-full bg-current" /> Exact match
                  </span>
                  <span className="tabular text-xs text-muted-foreground">100/100</span>
                </div>
                <ul className="space-y-1.5 text-[13px]">
                  {[
                    "Invoice reference INV-1010 appears in the payment reference",
                    "Payer “Brightside Dental Group” matches the customer",
                    "Amount $4,730.00 equals the outstanding balance exactly",
                  ].map((t) => (
                    <li key={t} className="flex items-start gap-2">
                      <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-success" /> {t}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </section>

        {/* Features */}
        <section id="features" className="mx-auto max-w-6xl scroll-mt-20 px-5 py-16">
          <div className="mx-auto mb-10 max-w-2xl text-center">
            <h2 className="text-balance text-3xl font-semibold tracking-tight">Everything between “invoice sent” and “money matched”</h2>
            <p className="mt-3 text-muted-foreground">One calm place to see what you're owed, what has arrived, and what doesn't add up.</p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {features.map((f) => (
              <div key={f.title} className="rounded-lg border border-border bg-surface p-5 shadow-card transition-colors hover:border-primary/30">
                <span className="flex size-9 items-center justify-center rounded-md bg-primary/10 text-primary">
                  <f.icon className="size-4" />
                </span>
                <h3 className="mt-4 text-[15px] font-semibold tracking-tight">{f.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{f.body}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Trust */}
        <section id="trust" className="mx-auto max-w-6xl scroll-mt-20 px-5 py-16">
          <div className="grid items-center gap-10 rounded-2xl border border-border bg-surface p-6 shadow-card sm:p-10 lg:grid-cols-2">
            <div>
              <span className="flex size-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <ShieldCheck className="size-5" />
              </span>
              <h2 className="mt-5 text-balance text-3xl font-semibold tracking-tight">AI helps. Rules decide. You confirm.</h2>
              <p className="mt-3 leading-relaxed text-muted-foreground">
                Financial records can't rest on a model's guess. LedgerPilot matches payments with transparent, deterministic rules. AI is used only to read receipts and to word explanations — it can never create, match or confirm a transaction. Every consequential action asks for your approval and is written to an audit log.
              </p>
              <p className="mt-3 text-sm text-muted-foreground">All amounts are stored as exact integer cents, so totals always add up.</p>
            </div>
            <div className="rounded-lg border border-border bg-background p-5">
              <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">The scoring rules, in full</p>
              <ul className="mt-4 divide-y divide-border">
                {rules.map(([label, pts]) => (
                  <li key={label} className="flex items-center justify-between py-3 text-sm">
                    <span>{label}</span>
                    <span className="tabular font-semibold text-primary">{pts}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-xs text-muted-foreground">A score of 80+ with an exact balance is an exact match. Anything less goes to you for review.</p>
            </div>
          </div>
        </section>

        {/* CTA */}
        <section className="mx-auto max-w-3xl px-5 py-20 text-center">
          <h2 className="text-balance text-3xl font-semibold tracking-tight sm:text-4xl">See it with a real-looking month of books</h2>
          <p className="mt-3 text-muted-foreground">Explore invoices, reconcile payments and ask the Finance Agent — all in your browser.</p>
          <div className="mt-7 flex justify-center">
            <Button asChild variant="primary" size="lg">
              <Link href="/dashboard">
                Open the live demo <ArrowRight />
              </Link>
            </Button>
          </div>
        </section>
      </main>

      <footer className="border-t border-border">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-5 py-6 text-xs text-muted-foreground sm:flex-row">
          <span>© 2026 {siteConfig.name}. Demo data is fictional.</span>
          <span>{authConfigured() ? "Demo data is fictional. Signed-in accounts get their own private workspace." : "Accounts and live data are not yet available — this is a demonstration build."}</span>
        </div>
      </footer>
    </div>
  );
}
