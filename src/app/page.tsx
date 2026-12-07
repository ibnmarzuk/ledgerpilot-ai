import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  Bot,
  CheckCircle2,
  FileText,
  GitCompareArrows,
  Plus,
  ReceiptText,
  ShieldCheck,
  Users,
  Wallet,
} from "lucide-react";
import { AuthControls } from "@/components/layout/auth-controls";
import { Logo } from "@/components/layout/logo";
import { siteConfig } from "@/config/site";
import { authConfigured } from "@/server/session";

const GREEN = "#0e2a1c";
const LIME = "#c6ff3d";
const ACCENT = "text-[#2b7a4b]";

const features = [
  { icon: FileText, title: "Invoices that track themselves", body: "Draft, pending, partially paid, paid, overdue — worked out from real payments and due dates, never set by hand." },
  { icon: ReceiptText, title: "Receipts to data", body: "Upload a receipt and AI reads out a draft. You review every field before anything is saved." },
  { icon: GitCompareArrows, title: "Explainable matching", body: "Fixed rules compare references, amounts and payer names, then show exactly why a match was suggested." },
  { icon: Wallet, title: "Partial payments, handled", body: "Short payments and discrepancies are flagged, with an exact outstanding balance per invoice." },
  { icon: Users, title: "Customer balances", body: "Every customer's invoices, payments and what they owe, in one profile." },
  { icon: Bot, title: "A Finance Agent you can trust", body: "Ask what needs attention. Answers come from your data, and it can only propose actions — never take them." },
];

const steps = [
  { n: "01", title: "Record or upload", body: "Add a payment, or drop in a receipt. AI drafts the fields; you check them." },
  { n: "02", title: "Rules propose, and explain", body: "Each payment is scored against open invoices. You see every reason behind the suggestion." },
  { n: "03", title: "You confirm", body: "Nothing is applied until you approve it. Every decision lands in an audit log." },
];

const faqs = [
  ["Do I need an account to try it?", "No. Open the demo and everything works with fictional data stored only in your browser. Create an account when you want your own books saved."],
  ["Can the AI move or confirm money?", "No. AI only reads receipts and words explanations. Matching is done by fixed, published rules, and every consequential action waits for your confirmation."],
  ["Does it connect to my bank?", "Not yet. You enter payments or upload receipts. There are no bank feeds or invented integrations."],
  ["Which currencies are supported?", "US dollars for now. All amounts are stored as exact integer cents, so totals always add up."],
];

const rowA = ["Mobile app · INV-1042", "$1,200.00", "Exact match", "Overdue 12 days", "$4,730.00", "Receipt → draft", "Partial payment", "$320.00", "Net 14 terms"];
const rowB = ["Brand refresh", "$2,400.00", "Needs review", "Paid in full", "$520.00", "Customer balance", "INV-1010", "$980.00", "Audit logged"];

function Marquee({ items, reverse }: { items: string[]; reverse?: boolean }) {
  const list = [...items, ...items];
  return (
    <div className="flex overflow-hidden" aria-hidden>
      <div className={`flex shrink-0 gap-3 pr-3 ${reverse ? "animate-marquee-reverse" : "animate-marquee"}`}>
        {list.map((t, i) => {
          const money = t.startsWith("$");
          return (
            <span
              key={i}
              className={`whitespace-nowrap rounded-full px-5 py-2.5 text-sm ${
                money ? "font-mono font-semibold text-[#c6ff3d]" : "border border-border bg-surface/70 text-foreground/80"
              }`}
              style={money ? { background: GREEN } : undefined}
            >
              {t}
            </span>
          );
        })}
      </div>
    </div>
  );
}

function Chip({ className, icon, title, sub, delay = "0s" }: { className: string; icon: React.ReactNode; title: string; sub: string; delay?: string }) {
  return (
    <div className={`absolute z-10 flex animate-float items-center gap-2.5 rounded-2xl bg-white py-2 pl-2 pr-4 shadow-[0_10px_30px_-10px_rgba(14,42,28,0.35)] ${className}`} style={{ animationDelay: delay }}>
      <span className="flex size-8 items-center justify-center rounded-full text-[#c6ff3d]" style={{ background: GREEN }}>
        {icon}
      </span>
      <span className="leading-tight">
        <span className="block text-[12px] font-semibold text-[#0e1e16]">{title}</span>
        <span className="block text-[11px] text-[#60706a]">{sub}</span>
      </span>
    </div>
  );
}

function HeroVisual() {
  return (
    <div className="relative mx-auto aspect-square w-full max-w-[460px]" aria-label="Illustration: a payment being matched to an invoice">
      {/* dotted sphere */}
      <div className="absolute inset-[6%] rounded-full" style={{ background: "radial-gradient(circle at 35% 28%, #1f6b43 0%, #0e2a1c 62%, #081a11 100%)", boxShadow: "0 40px 80px -30px rgba(14,42,28,0.6)" }} />
      <div
        className="absolute inset-[6%] rounded-full opacity-90"
        style={{
          backgroundImage: "radial-gradient(rgba(244,243,236,0.8) 1.3px, transparent 1.8px)",
          backgroundSize: "13px 13px",
          WebkitMaskImage: "radial-gradient(circle at 34% 28%, #000 8%, transparent 72%)",
          maskImage: "radial-gradient(circle at 34% 28%, #000 8%, transparent 72%)",
        }}
      />
      {/* orbit */}
      <div className="absolute inset-0 animate-orbit">
        <svg viewBox="0 0 100 100" className="size-full">
          <circle cx="50" cy="50" r="48" fill="none" stroke={LIME} strokeOpacity="0.7" strokeWidth="0.5" strokeDasharray="0.1 2.4" strokeLinecap="round" />
          <circle cx="50" cy="2" r="1.8" fill={LIME} />
          <circle cx="93" cy="68" r="1.4" fill={LIME} />
          <circle cx="12" cy="74" r="1.2" fill={LIME} />
        </svg>
      </div>
      {/* ledger sheet */}
      <div className="absolute bottom-[14%] left-[10%] z-10 w-[34%] -rotate-6 rounded-xl bg-[#f4f3ec] p-3 shadow-[0_20px_40px_-15px_rgba(0,0,0,0.5)]">
        <div className="mb-2 h-2 w-8 rounded-full" style={{ background: GREEN }} />
        {[88, 70, 80, 55].map((w, i) => (
          <div key={i} className="mb-1.5 h-1.5 rounded-full bg-[#0e2a1c]/25" style={{ width: `${w}%` }} />
        ))}
        <div className="mt-3 flex items-center gap-1.5 text-[10px] font-semibold text-[#2b7a4b]">
          <CheckCircle2 className="size-3.5" /> Matched
        </div>
      </div>

      <Chip className="left-[2%] top-[8%]" icon={<CheckCircle2 className="size-4" />} title="Payment received" sub="$4,730.00 · Brightside Dental" />
      <Chip className="-right-1 top-[34%]" icon={<GitCompareArrows className="size-4" />} title="Exact match · 100/100" sub="INV-1010 · reference found" delay="1.2s" />
      <Chip className="bottom-[8%] right-[4%]" icon={<ShieldCheck className="size-4" />} title="Awaiting your OK" sub="Nothing applied until you confirm" delay="2.2s" />
    </div>
  );
}

const navLink = "rounded-full px-3.5 py-2 text-sm text-foreground/70 transition-colors hover:bg-black/5 hover:text-foreground";

export default function LandingPage() {
  const auth = authConfigured();
  return (
    <div className="theme-light min-h-screen overflow-x-clip bg-background text-foreground">
      {/* Floating nav */}
      <header className="sticky top-3 z-30 px-3">
        <div className="mx-auto flex h-14 max-w-3xl items-center justify-between rounded-full bg-white/90 pl-4 pr-2 shadow-[0_8px_30px_-12px_rgba(14,42,28,0.25)] ring-1 ring-black/5 backdrop-blur-xl">
          <Logo href="/" label="LedgerPilot AI — home" />
          <nav aria-label="Primary" className="flex items-center gap-0.5">
            <a href="#product" className={`${navLink} hidden md:block`}>Product</a>
            <a href="#how-it-works" className={`${navLink} hidden md:block`}>How it works</a>
            <a href="#trust" className={`${navLink} hidden md:block`}>Trust</a>
            <a href="#faq" className={`${navLink} hidden md:block`}>FAQ</a>
            {auth && <AuthControls />}
            <Link
              href="/dashboard"
              className="ml-1 inline-flex items-center gap-2 rounded-full py-1.5 pl-4 pr-1.5 text-sm font-medium text-white transition-transform hover:scale-[1.03] active:scale-[0.98]"
              style={{ background: GREEN }}
            >
              Open the app
              <span className="flex size-7 items-center justify-center rounded-full text-[#0e2a1c]" style={{ background: LIME }}>
                <ArrowUpRight className="size-4" />
              </span>
            </Link>
          </nav>
        </div>
      </header>

      <main>
        {/* Hero */}
        <section className="mx-auto grid max-w-6xl items-center gap-10 px-5 pb-10 pt-14 md:grid-cols-[1.05fr_1fr] md:pt-20">
          <div>
            <p className="mb-5 inline-flex items-center gap-2 rounded-full bg-white px-3 py-1.5 text-xs font-medium ring-1 ring-black/5 animate-fade-up">
              <span className="size-1.5 animate-pulse-dot rounded-full bg-[#2b7a4b]" /> AI-assisted financial operations
            </p>
            <h1 className="text-balance text-5xl font-light leading-[1.02] tracking-tight animate-fade-up sm:text-7xl" style={{ animationDelay: "60ms" }}>
              Know where your <span className="font-bold">money is.</span>
              <br />
              <span className={`font-bold ${ACCENT}`}>Know what needs attention.</span>
            </h1>
            <p className="mt-6 max-w-md text-pretty text-base leading-relaxed text-muted-foreground animate-fade-up sm:text-lg" style={{ animationDelay: "120ms" }}>
              Match every payment to the right invoice — and see exactly why. Built for freelancers, agencies and small businesses.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3 animate-fade-up" style={{ animationDelay: "180ms" }}>
              <Link
                href="/dashboard"
                className="inline-flex items-center gap-2.5 rounded-full py-2.5 pl-6 pr-2.5 text-sm font-semibold text-white shadow-lg shadow-[#0e2a1c]/20 transition-transform hover:scale-[1.03] active:scale-[0.98]"
                style={{ background: GREEN }}
              >
                Open the app
                <span className="flex size-8 items-center justify-center rounded-full text-[#0e2a1c]" style={{ background: LIME }}>
                  <ArrowUpRight className="size-4" />
                </span>
              </Link>
              <a href="#how-it-works" className="inline-flex items-center rounded-full bg-white px-6 py-3 text-sm font-medium ring-1 ring-black/10 transition-transform hover:scale-[1.03] active:scale-[0.98]">
                See how it works
              </a>
            </div>
            <p className="mt-4 text-xs text-muted-foreground">
              {auth ? "Try it without an account, or sign in to save your own books." : "No sign-up needed · Demo data is fictional and stays in your browser."}
            </p>
          </div>
          <HeroVisual />
        </section>

        {/* Marquee */}
        <section className="relative py-10" aria-label="What LedgerPilot tracks">
          <div className="space-y-3 [mask-image:linear-gradient(90deg,transparent,#000_12%,#000_88%,transparent)]">
            <Marquee items={rowA} />
            <Marquee items={rowB} reverse />
          </div>
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center px-4">
            <p className="rounded-full px-7 py-4 text-center text-lg font-semibold tracking-tight text-white shadow-2xl sm:text-2xl" style={{ background: GREEN }}>
              Unmatched payments. Lost receipts. <span style={{ color: LIME }}>No trail.</span>
            </p>
          </div>
        </section>

        {/* Product */}
        <section id="product" className="mx-auto max-w-6xl px-5 py-20">
          <div className="mb-12 max-w-2xl">
            <p className={`text-sm font-semibold ${ACCENT}`}>Product</p>
            <h2 className="mt-2 text-balance text-4xl font-semibold tracking-tight sm:text-5xl">Everything between “invoice sent” and “money matched.”</h2>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {features.map((f) => (
              <div key={f.title} className="group rounded-3xl bg-white p-6 ring-1 ring-black/5 transition-all hover:-translate-y-1 hover:shadow-xl hover:shadow-[#0e2a1c]/10">
                <span className="flex size-11 items-center justify-center rounded-2xl text-[#c6ff3d]" style={{ background: GREEN }}>
                  <f.icon className="size-5" />
                </span>
                <h3 className="mt-5 text-lg font-semibold tracking-tight">{f.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{f.body}</p>
              </div>
            ))}
          </div>
        </section>

        {/* How it works */}
        <section id="how-it-works" className="mx-auto max-w-6xl px-5 py-20">
          <div className="grid gap-10 lg:grid-cols-[1fr_1.1fr]">
            <div>
              <p className={`text-sm font-semibold ${ACCENT}`}>How it works</p>
              <h2 className="mt-2 text-balance text-4xl font-semibold tracking-tight sm:text-5xl">Three steps. You stay in charge.</h2>
              <ol className="mt-10 space-y-6">
                {steps.map((s) => (
                  <li key={s.n} className="flex gap-5">
                    <span className="font-mono text-sm font-semibold text-[#2b7a4b]">{s.n}</span>
                    <div>
                      <h3 className="text-lg font-semibold tracking-tight">{s.title}</h3>
                      <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{s.body}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
            <div className="rounded-3xl p-6 text-[#f4f3ec] sm:p-8" style={{ background: GREEN }}>
              <p className="text-xs font-medium uppercase tracking-wider text-[#f4f3ec]/60">The scoring rules, in full</p>
              <ul className="mt-5 divide-y divide-white/10">
                {[["Invoice reference found", "+50"], ["Amount equals the open balance", "+30"], ["Payer matches the customer", "+20"]].map(([label, pts]) => (
                  <li key={label} className="flex items-center justify-between py-4 text-[15px]">
                    <span>{label}</span>
                    <span className="font-mono font-semibold" style={{ color: LIME }}>{pts}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-4 text-sm text-[#f4f3ec]/70">A score of 80+ with an exact balance is an exact match. Anything less goes to you for review.</p>
            </div>
          </div>
        </section>

        {/* Trust */}
        <section id="trust" className="mx-auto max-w-6xl px-5 py-20">
          <div className="rounded-[2rem] bg-white p-8 ring-1 ring-black/5 sm:p-12">
            <span className="flex size-12 items-center justify-center rounded-2xl text-[#c6ff3d]" style={{ background: GREEN }}>
              <ShieldCheck className="size-6" />
            </span>
            <h2 className="mt-6 max-w-2xl text-balance text-4xl font-semibold tracking-tight sm:text-5xl">AI helps. Rules decide. You confirm.</h2>
            <p className="mt-4 max-w-2xl text-lg leading-relaxed text-muted-foreground">
              Financial records can&apos;t rest on a model&apos;s guess. LedgerPilot matches payments with transparent, deterministic rules. AI is used only to read receipts and word explanations — it can never create, match or confirm a transaction.
            </p>
            <div className="mt-8 grid gap-3 sm:grid-cols-3">
              {["Every action asks for approval", "Every decision is audit-logged", "Amounts stored as exact integer cents"].map((t) => (
                <p key={t} className="flex items-start gap-2.5 rounded-2xl bg-background p-4 text-sm font-medium">
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-[#2b7a4b]" /> {t}
                </p>
              ))}
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="mx-auto max-w-3xl px-5 py-20">
          <p className={`text-sm font-semibold ${ACCENT}`}>FAQ</p>
          <h2 className="mt-2 text-4xl font-semibold tracking-tight">Quick answers</h2>
          <div className="mt-8 space-y-3">
            {faqs.map(([q, a]) => (
              <details key={q} className="group rounded-2xl bg-white p-5 ring-1 ring-black/5 open:shadow-lg open:shadow-[#0e2a1c]/5">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-[15px] font-semibold [&::-webkit-details-marker]:hidden">
                  {q}
                  <Plus className="size-5 shrink-0 text-[#2b7a4b] transition-transform group-open:rotate-45" />
                </summary>
                <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{a}</p>
              </details>
            ))}
          </div>
        </section>

        {/* CTA */}
        <section className="mx-auto max-w-5xl px-5 pb-24">
          <div className="rounded-[2rem] px-6 py-16 text-center sm:px-12" style={{ background: GREEN }}>
            <h2 className="mx-auto max-w-2xl text-balance text-4xl font-semibold tracking-tight text-[#f4f3ec] sm:text-5xl">See a real-looking month of books.</h2>
            <p className="mx-auto mt-4 max-w-md text-[#f4f3ec]/70">Explore invoices, reconcile payments and ask the Finance Agent — in seconds.</p>
            <Link href="/dashboard" className="mt-8 inline-flex items-center gap-2.5 rounded-full py-2.5 pl-6 pr-2.5 text-sm font-semibold text-[#0e2a1c] transition-transform hover:scale-[1.03] active:scale-[0.98]" style={{ background: LIME }}>
              Open the app
              <span className="flex size-8 items-center justify-center rounded-full text-[#c6ff3d]" style={{ background: GREEN }}>
                <ArrowRight className="size-4" />
              </span>
            </Link>
          </div>
        </section>
      </main>

      <footer className="border-t border-border">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-5 py-8 text-xs text-muted-foreground sm:flex-row">
          <Logo href="/" label="LedgerPilot AI — home" />
          <span>© 2026 {siteConfig.name}. Demo data is fictional.</span>
        </div>
      </footer>
    </div>
  );
}
