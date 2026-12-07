/**
 * Money helpers. All amounts in LedgerPilot are INTEGER MINOR UNITS (cents).
 * Floating point is only ever used for display formatting, never for arithmetic
 * that is persisted or compared.
 */

import { currencyLocale } from "@/lib/currencies";

export const DEFAULT_CURRENCY = "USD";

/**
 * The workspace's currency, set once when the workspace loads. A workspace uses one
 * currency, so every amount on screen is formatted in it without passing it around.
 */
let activeCurrency = DEFAULT_CURRENCY;
export function setActiveCurrency(code: string | undefined): void {
  activeCurrency = code || DEFAULT_CURRENCY;
}

export function formatMoney(
  minor: number,
  opts: { currency?: string; compact?: boolean; signed?: boolean } = {},
): string {
  const { currency = activeCurrency, compact = false, signed = false } = opts;
  const formatter = new Intl.NumberFormat(currencyLocale(currency), {
    style: "currency",
    currency,
    notation: compact ? "compact" : "standard",
    maximumFractionDigits: compact ? 1 : 2,
    minimumFractionDigits: compact ? 0 : 2,
    signDisplay: signed ? "exceptZero" : "auto",
  });
  return formatter.format(minor / 100);
}

/**
 * Parse a user-entered decimal string ("1,250.50") into integer minor units
 * without going through floating point. Returns null for invalid input.
 */
export function parseMoneyToMinor(input: string): number | null {
  const cleaned = input.trim().replace(/[,\s]/g, "").replace(/^\p{Sc}/u, "");
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  const [whole, frac = ""] = cleaned.split(".");
  const minor = Number(whole) * 100 + Number(frac.padEnd(2, "0"));
  return Number.isSafeInteger(minor) ? minor : null;
}

/** Integer minor units -> plain decimal string for form inputs ("1250.50"). */
export function minorToInput(minor: number): string {
  const sign = minor < 0 ? "-" : "";
  const abs = Math.abs(minor);
  return `${sign}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
}

/** Percentage in basis points (750 -> "7.5%"). */
export function formatBps(bps: number): string {
  return `${Number((bps / 100).toFixed(2))}%`;
}

/** Round-half-up integer multiplication by basis points. */
export function applyBps(minor: number, bps: number): number {
  return Math.round((minor * bps) / 10_000);
}
