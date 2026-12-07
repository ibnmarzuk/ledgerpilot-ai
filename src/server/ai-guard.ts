import { NextResponse } from "next/server";
import { rateLimit } from "@/server/rate-limit";
import { authConfigured, sessionUserId } from "@/server/session";

/**
 * Per-user throttle for the paid AI endpoints. Keyed by signed-in user id; without accounts
 * it falls back to the caller's IP. Returns a ready 429 response when over the limit.
 */
export async function guardAi(request: Request, scope: "agent" | "receipt", max: number, windowMs: number): Promise<NextResponse | null> {
  let who = authConfigured() ? await sessionUserId() : null;
  if (!who) who = `ip:${request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown"}`;
  const r = rateLimit(`${scope}:${who}`, max, windowMs);
  if (r.ok) return null;
  return NextResponse.json(
    { error: `You're going a bit fast. Try again in ${r.retryAfterSeconds} seconds.` },
    { status: 429, headers: { "retry-after": String(r.retryAfterSeconds) } },
  );
}
