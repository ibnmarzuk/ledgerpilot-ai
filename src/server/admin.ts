import { sql } from "drizzle-orm";
import type { Db } from "@/server/repo";

export interface AdminUserRow {
  id: string;
  email: string;
  name: string;
  createdAt: number;
  lastSignInAt: number | null;
  customers: number;
  invoices: number;
  payments: number;
  billedMinor: number;
}

/** Per-account record counts, keyed by Clerk user id. Counts only: never invoice contents. */
export async function workspaceCounts(db: Db): Promise<Map<string, Pick<AdminUserRow, "customers" | "invoices" | "payments" | "billedMinor">>> {
  const res = (await db.execute(sql`
    select u.clerk_user_id as id,
      (select count(*)::int from customers c where c.business_id = u.business_id) as customers,
      (select count(*)::int from invoices i where i.business_id = u.business_id) as invoices,
      (select count(*)::int from payments p where p.business_id = u.business_id) as payments,
      (select coalesce(sum(i.total_minor), 0)::bigint from invoices i where i.business_id = u.business_id and i.status <> 'draft') as billed
    from users u`)) as unknown as { rows?: Record<string, unknown>[] } | Record<string, unknown>[];
  const rows = Array.isArray(res) ? res : (res.rows ?? []);
  const out = new Map<string, Pick<AdminUserRow, "customers" | "invoices" | "payments" | "billedMinor">>();
  for (const r of rows) {
    out.set(String(r.id), { customers: Number(r.customers), invoices: Number(r.invoices), payments: Number(r.payments), billedMinor: Number(r.billed) });
  }
  return out;
}
