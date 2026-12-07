import Link from "next/link";
import { cn } from "@/lib/utils";

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn("size-8", className)} aria-hidden>
      <rect width="32" height="32" rx="8" fill="rgb(198 255 61)" />
      <path d="M9 22V10h3v9.4h6.5V22H9Z" fill="#0a0b0a" />
      <path d="M20 10.5 23.5 14 20 17.5" fill="none" stroke="#0a0b0a" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <Link href="/dashboard" className={cn("flex items-center gap-2.5", className)} aria-label="LedgerPilot AI — dashboard">
      <LogoMark />
      <span className="text-[15px] font-semibold tracking-tight">
        LedgerPilot <span className="text-primary">AI</span>
      </span>
    </Link>
  );
}
