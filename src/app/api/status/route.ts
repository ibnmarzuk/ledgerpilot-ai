import { NextResponse } from "next/server";
import { readServerCapabilities } from "@/lib/capabilities";
import { sessionUserId } from "@/server/session";

export const dynamic = "force-dynamic";

export async function GET() {
  const caps = readServerCapabilities();
  if (caps.auth) caps.signedIn = Boolean(await sessionUserId().catch(() => null));
  return NextResponse.json(caps, { headers: { "cache-control": "no-store" } });
}
