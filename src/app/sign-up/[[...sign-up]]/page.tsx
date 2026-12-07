import Link from "next/link";
import { SignUp } from "@clerk/nextjs";
import { Logo } from "@/components/layout/logo";
import { authConfigured } from "@/server/session";

export const metadata = { title: "Create account" };

export default function SignUpPage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-8 px-4 py-12">
      <Logo />
      {authConfigured() ? (
        <SignUp path="/sign-up" signInUrl="/sign-in" fallbackRedirectUrl="/dashboard" />
      ) : (
        <p className="max-w-sm text-center text-sm text-muted-foreground">
          Accounts aren&apos;t enabled on this deployment. You can still use the{" "}
          <Link href="/dashboard" className="text-primary underline underline-offset-4">demo workspace</Link>.
        </p>
      )}
    </main>
  );
}
