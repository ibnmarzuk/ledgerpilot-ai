"use client";

import Link from "next/link";
import { Show, UserButton } from "@clerk/nextjs";
import { Button } from "@/components/ui/button";

/**
 * Sign-in / account controls. Imports Clerk, so render it ONLY when auth is configured
 * (the callers gate on `caps.auth` / the server-side env check): Clerk hooks throw
 * without a <ClerkProvider>.
 */
export function AuthControls({ size = "sm", showCreate = true }: { size?: "sm" | "md"; showCreate?: boolean }) {
  return (
    <>
      <Show when="signed-out">
        <Button asChild variant="ghost" size={size}>
          <Link href="/sign-in">Sign in</Link>
        </Button>
        {showCreate && (
          <Button asChild variant="outline" size={size} className="hidden sm:inline-flex">
            <Link href="/sign-up">Create account</Link>
          </Button>
        )}
      </Show>
      <Show when="signed-in">
        <UserButton />
      </Show>
    </>
  );
}
