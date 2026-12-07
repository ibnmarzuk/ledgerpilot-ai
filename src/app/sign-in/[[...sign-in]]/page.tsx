import Link from "next/link";
import { SignIn } from "@clerk/nextjs";
import { Logo } from "@/components/layout/logo";
import { authConfigured } from "@/server/session";

export const metadata = { title: "Sign in" };

export default function SignInPage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-8 px-4 py-12">
      <Logo />
      {authConfigured() ? (
        <SignIn path="/sign-in" signUpUrl="/sign-up" fallbackRedirectUrl="/dashboard" />
      ) : (
        <p className="max-w-sm text-center text-sm text-muted-foreground">
          Accounts aren&apos;t enabled on this deployment. You can still use the{" "}
          <Link href="/dashboard" className="text-primary underline underline-offset-4">demo workspace</Link>.
        </p>
      )}
    </main>
  );
}
