import Link from "next/link";
import { Button } from "@/components/ui/button";
import { LogoMark } from "@/components/layout/logo";

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 px-6 text-center">
      <LogoMark className="size-10" />
      <h1 className="text-2xl font-semibold tracking-tight">Page not found</h1>
      <p className="max-w-sm text-sm text-muted-foreground">That page doesn&apos;t exist. Head back to your dashboard.</p>
      <Button asChild variant="primary">
        <Link href="/dashboard">Back to dashboard</Link>
      </Button>
    </div>
  );
}
