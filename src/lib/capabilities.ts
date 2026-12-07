/** Which optional integrations are configured on the server. Booleans only — never values. */
export interface Capabilities {
  ai: boolean;
  database: boolean;
  auth: boolean;
  /**
   * True when workspace data is read from / written to the database.
   * Requires a database AND an explicit `ALLOW_UNAUTHENTICATED_DB=true` opt-in
   * (auth is not yet in the request path) — otherwise anyone with the URL could edit the books.
   */
  persistence: boolean;
  model: string | null;
}

export function readServerCapabilities(): Capabilities {
  const database = Boolean(process.env.DATABASE_URL);
  return {
    ai: Boolean(process.env.GEMINI_API_KEY),
    database,
    auth: Boolean(process.env.CLERK_SECRET_KEY && process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY),
    persistence: database && process.env.ALLOW_UNAUTHENTICATED_DB === "true",
    model: process.env.GEMINI_API_KEY ? process.env.GEMINI_MODEL || "gemini-2.5-flash" : null,
  };
}
