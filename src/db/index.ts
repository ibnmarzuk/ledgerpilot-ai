import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import * as schema from "./schema";
import type { Db } from "@/server/repo";
import { ensureSchema } from "./ensure-schema";

/**
 * Server-only database access.
 *
 *  - `DATABASE_URL=postgres(ql)://…`  → Neon PostgreSQL over HTTP (serverless friendly).
 *  - `DATABASE_URL=pglite:<dir>`      → embedded Postgres for LOCAL development/testing only.
 *    Refused on Vercel. The schema is applied automatically from ./drizzle.
 *
 * `DATABASE_URL` is read from the server environment and never reaches the browser.
 * When it is not set the app runs in demo mode and `getDb()` returns null — callers
 * must handle that explicitly instead of assuming a database exists.
 *
 * NOTE: server code only (route handlers / server components) — never a "use client" file.
 */

let cached: Promise<Db> | null = null;

async function createDb(url: string): Promise<Db> {
  if (url.startsWith("pglite:")) {
    if (process.env.VERCEL) throw new Error("pglite is for local development only");
    const dir = url.slice("pglite:".length) || "memory://";
    const [{ PGlite }, { drizzle: drizzlePglite }, { migrate }] = await Promise.all([
      import("@electric-sql/pglite"),
      import("drizzle-orm/pglite"),
      import("drizzle-orm/pglite/migrator"),
    ]);
    const db = drizzlePglite(new PGlite(dir), { schema });
    await migrate(db, { migrationsFolder: `${process.cwd()}/drizzle` });
    return db as unknown as Db;
  }
  const db = drizzle(neon(url), { schema }) as unknown as Db;
  await ensureSchema(db); // first request on a brand-new database creates the tables
  return db;
}

export function getDb(): Promise<Db> | null {
  const url = process.env.DATABASE_URL;
  if (!url) return null;
  cached ??= createDb(url).catch((e) => {
    cached = null; // allow retry after a transient failure
    throw e;
  });
  return cached;
}

export function isDatabaseConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL);
}

export { schema };
