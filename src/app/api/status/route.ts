import { NextResponse } from "next/server";
import { readServerCapabilities } from "@/lib/capabilities";
import { sessionIsAdmin, sessionUserId } from "@/server/session";

export const dynamic = "force-dynamic";

export async function GET() {
  const caps = readServerCapabilities();
  if (caps.auth) {
    caps.signedIn = Boolean(await sessionUserId().catch(() => null));
    if (caps.signedIn) caps.isAdmin = await sessionIsAdmin().catch(() => false);
  }
  return NextResponse.json(caps, { headers: { "cache-control": "no-store" } });
}
