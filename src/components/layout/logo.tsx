import Link from "next/link";
import { cn } from "@/lib/utils";

/**
 * LedgerPilot mark: a ledger "L" whose foot launches into a forward arrow —
 * money moving to the right place. Deep green tile, lime stroke.
 */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={cn("size-8", className)} aria-hidden>
      <rect width="40" height="40" rx="12" fill="#0e2a1c" />
      <rect x="0.75" y="0.75" width="38.5" height="38.5" rx="11.25" fill="none" stroke="#c6ff3d" strokeOpacity="0.28" strokeWidth="1.5" />
      {/* the "L" */}
      <path d="M13.5 10.5v17.5h7.5" fill="none" stroke="#c6ff3d" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" />
      {/* the launch arrow */}
      <path d="M19 21.5 28.5 12m0 0H22m6.5 0v6.5" fill="none" stroke="#f4f3ec" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function Logo({
  className,
  href = "/dashboard",
  label = "LedgerPilot AI — home",
}: {
  className?: string;
  href?: string;
  label?: string;
}) {
  return (
    <Link href={href} className={cn("flex items-center gap-2.5", className)} aria-label={label}>
      <LogoMark />
      <span className="text-[15px] font-semibold tracking-tight">
        LedgerPilot<span className="ml-1 rounded-md bg-[#0e2a1c] px-1.5 py-0.5 text-[11px] font-bold tracking-wide text-[#c6ff3d] ring-1 ring-[#c6ff3d]/25">AI</span>
      </span>
    </Link>
  );
}
