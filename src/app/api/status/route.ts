import { NextResponse } from "next/server";
import { readServerCapabilities } from "@/lib/capabilities";

export const dynamic = "force-dynamic";

export function GET() {
  return NextResponse.json(readServerCapabilities(), { headers: { "cache-control": "no-store" } });
}
