/** Which optional integrations are configured on the server. Booleans only — never values. */
export interface Capabilities {
  ai: boolean;
  database: boolean;
  auth: boolean;
  /**
   * True when workspace data is read from / written to the database.
   * Requires a database AND either Clerk (data is then per signed-in user) or an explicit
   * `ALLOW_UNAUTHENTICATED_DB=true` opt-in. With Clerk configured the opt-in is ignored.
   */
  persistence: boolean;
  /** Whether THIS request has a signed-in user. Only meaningful when `auth` is true. */
  signedIn: boolean;
  /** Whether THIS request is the platform admin (Clerk public metadata role "admin"). */
  isAdmin: boolean;
  model: string | null;
}

export function readServerCapabilities(): Capabilities {
  const database = Boolean(process.env.DATABASE_URL);
  const auth = Boolean(process.env.CLERK_SECRET_KEY && process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY);
  return {
    ai: Boolean(process.env.GEMINI_API_KEY),
    database,
    auth,
    persistence: database && (auth || process.env.ALLOW_UNAUTHENTICATED_DB === "true"),
    signedIn: false,
    isAdmin: false,
    model: process.env.GEMINI_API_KEY ? process.env.GEMINI_MODEL || "gemini-2.5-flash" : null,
  };
}
