"use client";

import * as React from "react";
import Link from "next/link";
import { Menu, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Logo } from "@/components/layout/logo";
import { Notifications } from "@/components/layout/notifications";
import { SidebarBody } from "@/components/layout/sidebar";
import { Badge } from "@/components/ui/badge";
import { formatDate } from "@/lib/dates";
import { useWorkspace } from "@/features/workspace/store";
import { AuthControls } from "@/components/layout/auth-controls";
import { useCapabilities } from "@/lib/use-capabilities";

export function Topbar() {
  const [navOpen, setNavOpen] = React.useState(false);
  const { today, mode } = useWorkspace();
  const { caps } = useCapabilities();

  return (
    <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-border bg-background/75 px-4 backdrop-blur-xl sm:px-6 lg:px-8">
      <Dialog open={navOpen} onOpenChange={setNavOpen}>
        <Button variant="ghost" size="icon" className="lg:hidden" aria-label="Open navigation" onClick={() => setNavOpen(true)}>
          <Menu />
        </Button>
        <DialogContent title="Navigation" side="left" className="bg-background">
          <SidebarBody onNavigate={() => setNavOpen(false)} />
        </DialogContent>
      </Dialog>

      <Logo className="lg:hidden" />

      <div className="hidden items-center gap-2 lg:flex">
        <Badge tone="primary" dot>
          {mode === "database" ? "Saved to your account" : "Preview mode"}
        </Badge>
        <span className="text-xs text-muted-foreground">
          {mode === "database" ? `Today is ${formatDate(today, "long")}` : `Workspace date pinned to ${formatDate(today, "long")}`}
        </span>
      </div>

      <div className="ml-auto flex items-center gap-1.5">
        <Button asChild variant="primary" size="sm" className="hidden sm:inline-flex">
          <Link href="/invoices/new">
            <Plus /> New invoice
          </Link>
        </Button>
        <Button asChild variant="primary" size="icon" className="sm:hidden" aria-label="New invoice">
          <Link href="/invoices/new">
            <Plus />
          </Link>
        </Button>
        <Notifications />
        {caps?.auth && <AuthControls />}
      </div>
    </header>
  );
}
