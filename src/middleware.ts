import { NextResponse, type NextFetchEvent, type NextRequest } from "next/server";
import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";

/**
 * Attaches the Clerk session to every request WHEN keys are configured; otherwise it is a
 * no-op so a keyless deployment (local preview) keeps working with no environment variables.
 *
 * With accounts on:
 *  - app pages need a signed-in user (signed-out visitors go to /sign-in, then back);
 *  - the AI endpoints answer 401 to signed-out callers, so nobody can spend the Gemini quota;
 *  - /api/workspace also checks the session itself (defence in depth).
 */
const isAppPage = createRouteMatcher([
  "/dashboard(.*)",
  "/invoices(.*)",
  "/customers(.*)",
  "/payments(.*)",
  "/reconciliation(.*)",
  "/finance-agent(.*)",
  "/reports(.*)",
  "/settings(.*)","/admin(.*)",
]);
const isAiEndpoint = createRouteMatcher(["/api/agent(.*)", "/api/extract-receipt(.*)"]);

const withClerk = clerkMiddleware(async (auth, req) => {
  if (!isAppPage(req) && !isAiEndpoint(req)) return;
  const { userId } = await auth();
  if (userId) return;
  if (isAiEndpoint(req)) return NextResponse.json({ error: "Sign in to use this feature" }, { status: 401 });
  const url = new URL("/sign-in", req.url);
  url.searchParams.set("redirect_url", `${req.nextUrl.pathname}${req.nextUrl.search}`);
  return NextResponse.redirect(url);
});

export default function middleware(request: NextRequest, event: NextFetchEvent) {
  if (!process.env.CLERK_SECRET_KEY || !process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY) {
    return NextResponse.next();
  }
  return withClerk(request, event);
}

export const config = {
  matcher: ["/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)", "/(api|trpc)(.*)"],
};
