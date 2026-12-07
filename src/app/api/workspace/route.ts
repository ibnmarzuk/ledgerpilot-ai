import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { readServerCapabilities } from "@/lib/capabilities";
import { DEMO_TODAY } from "@/lib/dates";
import * as repo from "@/server/repo";
import { customerSchema, invoiceSchema, paymentSchema, settingsSchema, fieldErrors } from "@/validation/schemas";

export const dynamic = "force-dynamic";

const uuid = z.string().uuid();
const pair = z.object({ paymentId: uuid, invoiceId: uuid });

/** Every mutation the client may request. Anything else is rejected before it touches the database. */
const actionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("addCustomer"), input: customerSchema }),
  z.object({ action: z.literal("addInvoice"), input: invoiceSchema }),
  z.object({ action: z.literal("issueInvoice"), invoiceId: uuid }),
  z.object({ action: z.literal("addPayment"), input: paymentSchema }),
  z.object({ action: z.literal("confirmMatches"), pairs: z.array(pair).min(1).max(100) }),
  z.object({ action: z.literal("rejectMatch"), ...pair.shape }),
  z.object({ action: z.literal("updateBusiness"), input: settingsSchema }),
  z.object({
    action: z.literal("logAgentRun"),
    run: z.object({ question: z.string().max(2000), intent: z.string().max(100), mode: z.enum(["demo", "gemini"]), answer: z.string().max(20000) }),
  }),
  z.object({ action: z.literal("resetDemo") }),
]);

const seedDemo = () => process.env.DEMO_SEED === "true";
const todayFor = () => (seedDemo() ? DEMO_TODAY : new Date().toISOString().slice(0, 10));

async function context() {
  if (!readServerCapabilities().persistence) return null;
  const pending = getDb();
  if (!pending) return null;
  const db = await pending;
  const businessId = await repo.ensureBusiness(db, { seedDemo: seedDemo() });
  return { db, businessId };
}

const snapshot = async (ctx: NonNullable<Awaited<ReturnType<typeof context>>>) => ({
  mode: "database" as const,
  today: todayFor(),
  state: await repo.loadWorkspace(ctx.db, ctx.businessId),
});

function fail(e: unknown) {
  if (e instanceof repo.RepoError) return NextResponse.json({ error: e.message }, { status: e.status });
  console.error("workspace route error", e instanceof Error ? e.message : "unknown");
  return NextResponse.json({ error: "Something went wrong saving your data." }, { status: 500 });
}

/** 404 when persistence is off, so the client falls back to browser-only demo mode. */
export async function GET() {
  try {
    const ctx = await context();
    if (!ctx) return NextResponse.json({ mode: "demo" }, { status: 404 });
    return NextResponse.json(await snapshot(ctx), { headers: { "cache-control": "no-store" } });
  } catch (e) {
    return fail(e);
  }
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const parsed = actionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request", fields: fieldErrors(parsed.error) }, { status: 400 });
  }

  try {
    const ctx = await context();
    if (!ctx) return NextResponse.json({ error: "Persistence is not enabled" }, { status: 404 });
    const { db, businessId } = ctx;
    const today = todayFor();
    const a = parsed.data;
    let id: string | undefined;
    let count: number | undefined;
    let newBusinessId = businessId;

    switch (a.action) {
      case "addCustomer":
        id = await repo.addCustomer(db, businessId, a.input);
        break;
      case "addInvoice":
        id = await repo.addInvoice(db, businessId, a.input);
        break;
      case "issueInvoice":
        await repo.issueInvoice(db, businessId, a.invoiceId);
        break;
      case "addPayment":
        id = await repo.addPayment(db, businessId, a.input, today);
        break;
      case "confirmMatches": {
        count = 0;
        for (const p of a.pairs) {
          try {
            await repo.confirmMatch(db, businessId, p.paymentId, p.invoiceId, today);
            count++;
          } catch (e) {
            if (!(e instanceof repo.RepoError)) throw e; // a stale pair is skipped, not fatal
          }
        }
        if (count === 0 && a.pairs.length === 1) throw new repo.RepoError("This match is no longer valid", 409);
        break;
      }
      case "rejectMatch":
        await repo.rejectMatch(db, businessId, a.paymentId, a.invoiceId, today);
        break;
      case "updateBusiness":
        await repo.updateBusiness(db, businessId, a.input);
        break;
      case "logAgentRun":
        await repo.logAgentRun(db, businessId, a.run);
        break;
      case "resetDemo":
        if (!seedDemo()) throw new repo.RepoError("Reset is only available on demo deployments", 409);
        newBusinessId = await repo.resetToDemo(db, businessId);
        break;
    }
    const state = await repo.loadWorkspace(db, newBusinessId);
    return NextResponse.json({ ok: true, id, count, today, state });
  } catch (e) {
    return fail(e);
  }
}
