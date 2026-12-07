/**
 * Dates are ISO calendar strings ("2026-12-07") everywhere in the domain layer.
 * All math is done in UTC to avoid timezone / hydration mismatches.
 */

/**
 * The demo workspace is pinned to a fixed "today" so seeded data (overdue
 * invoices, this-month revenue, ...) always renders consistently. Production
 * mode uses the real current date.
 */
export const DEMO_TODAY = "2026-12-07";

export function toDate(iso: string): Date {
  return new Date(`${iso}T00:00:00Z`);
}

export function addDays(iso: string, days: number): string {
  const d = toDate(iso);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function daysBetween(fromIso: string, toIso: string): number {
  return Math.round((toDate(toIso).getTime() - toDate(fromIso).getTime()) / 86_400_000);
}

export function formatDate(iso: string, style: "short" | "long" = "short"): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "UTC",
    month: "short",
    day: "numeric",
    year: style === "long" ? "numeric" : undefined,
  }).format(toDate(iso));
}

export function monthKey(iso: string): string {
  return iso.slice(0, 7);
}

export function monthLabel(key: string): string {
  return new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "short" }).format(
    toDate(`${key}-01`),
  );
}

export function relativeDay(iso: string, today: string): string {
  const diff = daysBetween(today, iso);
  if (diff === 0) return "today";
  if (diff === 1) return "tomorrow";
  if (diff === -1) return "yesterday";
  return diff > 0 ? `in ${diff} days` : `${-diff} days ago`;
}

/** Last `count` month keys ending at the month of `today`, oldest first. */
export function lastMonthKeys(today: string, count: number): string[] {
  const [y, m] = today.split("-").map(Number) as [number, number];
  const keys: string[] = [];
  for (let i = count - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(y, m - 1 - i, 1));
    keys.push(d.toISOString().slice(0, 7));
  }
  return keys;
}
