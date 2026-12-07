/**
 * Server-side session access. Clerk is loaded lazily so a deployment WITHOUT keys never
 * touches it (clerkMiddleware / auth() throw when keys are missing).
 */
export function authConfigured(): boolean {
  return Boolean(process.env.CLERK_SECRET_KEY && process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY);
}

/** The signed-in Clerk user id for this request, or null (signed out, or auth not configured). */
export async function sessionUserId(): Promise<string | null> {
  if (!authConfigured()) return null;
  const { auth } = await import("@clerk/nextjs/server");
  const { userId } = await auth();
  return userId ?? null;
}

/** Profile used only to label a brand-new workspace. Called once, on first sign-in. */
export async function sessionProfile(): Promise<{ email: string | null; name: string | null }> {
  const { currentUser } = await import("@clerk/nextjs/server");
  const user = await currentUser();
  const email = user?.primaryEmailAddress?.emailAddress ?? user?.emailAddresses[0]?.emailAddress ?? null;
  const name = [user?.firstName, user?.lastName].filter(Boolean).join(" ") || user?.username || null;
  return { email, name };
}

/** Platform admin = a signed-in user whose Clerk public metadata has role "admin". Set in the Clerk dashboard. */
export async function sessionIsAdmin(): Promise<boolean> {
  if (!authConfigured()) return false;
  const { currentUser } = await import("@clerk/nextjs/server");
  const user = await currentUser();
  return user?.publicMetadata?.role === "admin";
}
