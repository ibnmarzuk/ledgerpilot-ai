"use client";

import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { Show } from "@clerk/nextjs";

const GREEN = "#0e2a1c";
const LIME = "#c6ff3d";

const STYLES = {
  nav: { link: "ml-1 inline-flex items-center gap-2 rounded-full py-1.5 pl-4 pr-1.5 text-sm font-medium text-white", dot: "size-7", bg: GREEN, dotBg: LIME, fg: undefined, dotFg: GREEN },
  hero: { link: "inline-flex items-center gap-2.5 rounded-full py-2.5 pl-6 pr-2.5 text-sm font-semibold text-white shadow-lg shadow-[#0e2a1c]/20", dot: "size-8", bg: GREEN, dotBg: LIME, fg: undefined, dotFg: GREEN },
  final: { link: "mt-8 inline-flex items-center gap-2.5 rounded-full py-2.5 pl-6 pr-2.5 text-sm font-semibold", dot: "size-8", bg: LIME, dotBg: GREEN, fg: GREEN, dotFg: LIME },
} as const;

function Cta({ href, label, variant }: { href: string; label: string; variant: keyof typeof STYLES }) {
  const s = STYLES[variant];
  return (
    <Link
      href={href}
      className={`${s.link} transition-transform hover:scale-[1.03] active:scale-[0.98]`}
      style={{ background: s.bg, color: s.fg }}
    >
      {label}
      <span className={`flex items-center justify-center rounded-full ${s.dot}`} style={{ background: s.dotBg, color: s.dotFg }}>
        <ArrowUpRight className="size-4" />
      </span>
    </Link>
  );
}

/**
 * Primary landing-page button. With accounts on: "Get started" (sign-up) for visitors and
 * "Open the app" for people already signed in. Without accounts: straight into the app.
 * Clerk's <Show> needs a provider, so it is only used when `accounts` is true.
 */
export function AppCta({ variant, accounts }: { variant: keyof typeof STYLES; accounts: boolean }) {
  if (!accounts) return <Cta href="/dashboard" label="Open the app" variant={variant} />;
  return (
    <>
      <Show when="signed-out">
        <Cta href="/sign-up" label="Get started" variant={variant} />
      </Show>
      <Show when="signed-in">
        <Cta href="/dashboard" label="Open the app" variant={variant} />
      </Show>
    </>
  );
}
