import { readFile } from "node:fs/promises";
import path from "node:path";
import { sql } from "drizzle-orm";
import type { Db } from "@/server/repo";

const REQUIRED = ["businesses", "users", "customers", "invoices", "invoice_items", "documents", "payments", "reconciliation_matches", "agent_runs", "audit_logs"];

/**
 * Makes a fresh Neon database usable without a manual step: if any core table is missing,
 * apply drizzle/0000_init.sql. Statements that already exist (partial earlier runs) are skipped,
 * so it is safe to run repeatedly. Existing data is never altered or dropped.
 */
export async function ensureSchema(db: Db): Promise<void> {
  const res = (await db.execute(
    sql`select table_name from information_schema.tables where table_schema = 'public'`,
  )) as unknown as { rows?: { table_name: string }[] } | { table_name: string }[];
  const rows = Array.isArray(res) ? res : (res.rows ?? []);
  const have = new Set(rows.map((r) => r.table_name));
  if (REQUIRED.every((t) => have.has(t))) return;

  const file = await readFile(path.join(process.cwd(), "drizzle", "0000_init.sql"), "utf8");
  for (const stmt of file.split("--> statement-breakpoint").map((s) => s.trim()).filter(Boolean)) {
    try {
      await db.execute(sql.raw(stmt));
    } catch (e) {
      const msg = e instanceof Error ? `${e.message} ${(e as { cause?: { message?: string } }).cause?.message ?? ""}` : "";
      if (!/already exists/i.test(msg)) throw e;
    }
  }
}
