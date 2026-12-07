import { test } from "node:test";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { sql } from "drizzle-orm";
import * as schema from "@/db/schema";
import * as repo from "@/server/repo";
import { ensureSchema } from "@/db/ensure-schema";
import { workspaceCounts } from "@/server/admin";

test("a brand-new database gets its tables, and running again is harmless", async () => {
  const db = drizzle(new PGlite(), { schema }) as unknown as repo.Db;
  await ensureSchema(db);
  await ensureSchema(db);
  const id = await repo.ensureBusinessForUser(db, { clerkUserId: "u1", profile: async () => ({ email: "a@b.test", name: "A" }) });
  await repo.addCustomer(db, id, { name: "C", contactName: "", email: "", phone: "", address: "", notes: "" });
  const counts = await workspaceCounts(db);
  assert.equal(counts.get("u1")?.customers, 1);
  assert.equal(counts.get("u1")?.invoices, 0);
});

test("a half-created database is completed without errors or data loss", async () => {
  const db = drizzle(new PGlite(), { schema }) as unknown as repo.Db;
  await db.execute(sql`create type "user_role" as enum ('owner','admin','member')`).catch(() => {}); // may already be named differently
  await ensureSchema(db);
  const id = await repo.ensureBusinessForUser(db, { clerkUserId: "u2", profile: async () => ({ email: "b@b.test", name: null }) });
  await ensureSchema(db); // tables exist now: no-op, data intact
  assert.equal((await repo.loadWorkspace(db, id)).business.name.length > 0, true);
});
