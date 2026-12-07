import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import * as schema from "./schema";

/**
 * Server-only database access (Neon PostgreSQL over HTTP, serverless friendly).
 *
 * `DATABASE_URL` is read from the server environment and never reaches the browser.
 * When it is not set the app runs in demo mode and `getDb()` returns null — callers
 * must handle that explicitly instead of assuming a database exists.
 *
 * NOTE: this module must only be imported from server code (route handlers,
 * server actions, server components) — never from a "use client" file.
 */

let cached: ReturnType<typeof createDb> | null = null;

function createDb(url: string) {
  return drizzle(neon(url), { schema });
}

export function getDb() {
  const url = process.env.DATABASE_URL;
  if (!url) return null;
  cached ??= createDb(url);
  return cached;
}

export function isDatabaseConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL);
}

export { schema };
