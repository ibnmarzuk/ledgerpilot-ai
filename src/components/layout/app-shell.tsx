"use client";

import * as React from "react";
import { Loader2 } from "lucide-react";
import { Sidebar } from "@/components/layout/sidebar";
import { Topbar } from "@/components/layout/topbar";
import { Button } from "@/components/ui/button";
import { ToastProvider } from "@/components/ui/toast";
import { WorkspaceProvider, useWorkspace } from "@/features/workspace/store";

/** Holds back the page until the real workspace has loaded, so nothing flashes the wrong data. */
function Gate({ children }: { children: React.ReactNode }) {
  const { ready, loadError } = useWorkspace();
  if (loadError) {
    return (
      <div role="alert" className="mx-auto mt-16 max-w-md rounded-2xl border border-border bg-surface p-8 text-center shadow-card">
        <h1 className="text-lg font-semibold tracking-tight">We couldn&apos;t load your workspace</h1>
        <p className="mt-2 text-sm text-muted-foreground">{loadError}</p>
        <Button className="mt-5" variant="primary" onClick={() => window.location.reload()}>
          Try again
        </Button>
      </div>
    );
  }
  if (!ready) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center text-muted-foreground" role="status" aria-label="Loading your workspace">
        <Loader2 className="size-5 animate-spin" />
      </div>
    );
  }
  return <>{children}</>;
}

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <WorkspaceProvider>
      <ToastProvider>
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[70] focus:rounded-md focus:bg-primary focus:px-3 focus:py-2 focus:text-primary-foreground">
          Skip to content
        </a>
        <Sidebar />
        <div className="lg:pl-64">
          <Topbar />
          <main id="main" className="mx-auto w-full max-w-[1280px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
            <Gate>{children}</Gate>
          </main>
        </div>
      </ToastProvider>
    </WorkspaceProvider>
  );
}
