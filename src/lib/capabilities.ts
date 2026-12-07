/** Which optional integrations are configured on the server. Booleans only — never values. */
export interface Capabilities {
  ai: boolean;
  database: boolean;
  auth: boolean;
  model: string | null;
}

export function readServerCapabilities(): Capabilities {
  return {
    ai: Boolean(process.env.GEMINI_API_KEY),
    database: Boolean(process.env.DATABASE_URL),
    auth: Boolean(process.env.CLERK_SECRET_KEY && process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY),
    model: process.env.GEMINI_API_KEY ? process.env.GEMINI_MODEL || "gemini-2.5-flash" : null,
  };
}
