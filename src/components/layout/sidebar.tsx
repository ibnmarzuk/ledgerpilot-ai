"use client";

import { FlaskConical } from "lucide-react";
import { Logo } from "@/components/layout/logo";
import { NavLinks } from "@/components/layout/nav-links";
import { useWorkspace } from "@/features/workspace/store";
import { initials } from "@/lib/utils";

export function SidebarBody({ onNavigate }: { onNavigate?: () => void }) {
  const { state, mode } = useWorkspace();
  return (
    <div className="flex h-full flex-col px-4 py-5">
      <Logo className="mb-8 px-1" />
      <div className="-ml-4 flex-1 overflow-y-auto pl-4">
        <NavLinks onNavigate={onNavigate} />
      </div>
      <div className="mt-4 space-y-3">
        <div className="rounded-lg border border-primary/20 bg-primary/[0.06] p-3">
          <div className="flex items-center gap-2 text-xs font-medium text-primary">
            <FlaskConical className="size-3.5" />
            {mode === "database" ? "Database workspace" : "Demo workspace"}
          </div>
          <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
            {mode === "database"
              ? "Changes are validated on the server and saved to PostgreSQL. Sign-in is not enabled yet."
              : "Fictional data stored only in this browser. Connect a database and Clerk to go live."}
          </p>
        </div>
        <div className="flex items-center gap-3 rounded-lg border border-border bg-surface p-2.5">
          <div className="flex size-8 items-center justify-center rounded-full bg-surface-2 text-xs font-semibold text-primary">
            {initials(state.business.name)}
          </div>
          <div className="min-w-0">
            <p className="truncate text-[13px] font-medium">Demo Operator</p>
            <p className="truncate text-[11px] text-muted-foreground">{state.business.name}</p>
          </div>
        </div>
      </div>
    </div>
  );
}

export function Sidebar() {
  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 border-r border-border bg-background/80 backdrop-blur-xl lg:block">
      <SidebarBody />
    </aside>
  );
}
