import Link from "next/link";
import { cn } from "@/lib/utils";

/**
 * LedgerPilot mark: a bold, flat "L" (the ledger) whose foot is cut on a forward slant,
 * with a lime coin above it (the money being tracked). No tile, no outline, no glyph
 * tricks — it reads as a logo, not an app icon, and holds up at 16px.
 */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn("size-8", className)} aria-hidden>
      <path d="M5 3h7.5v17.5H25l-4.5 8H5V3Z" fill="#0e2a1c" />
      <circle cx="23.5" cy="9" r="5" fill="#b8f03a" />
    </svg>
  );
}

export function Logo({
  className,
  href = "/dashboard",
  label = "LedgerPilot — home",
}: {
  className?: string;
  href?: string;
  label?: string;
}) {
  return (
    <Link href={href} className={cn("flex items-center gap-2.5", className)} aria-label={label}>
      <LogoMark />
      <span className="text-[17px] font-semibold tracking-tight">
        Ledger<span className="font-light">Pilot</span>
      </span>
    </Link>
  );
}
