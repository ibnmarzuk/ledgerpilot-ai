"use client";

import * as React from "react";
import Link from "next/link";
import { Bell, CheckCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useReconciliation, useWorkspace } from "@/features/workspace/store";
import { buildInsights } from "@/services/insights";
import { cn } from "@/lib/utils";

const toneDot = {
  danger: "bg-danger",
  warning: "bg-warning",
  info: "bg-info",
  success: "bg-success",
} as const;

export function Notifications() {
  const { state, invoiceViews, today } = useWorkspace();
  const recon = useReconciliation();
  const [open, setOpen] = React.useState(false);
  const items = React.useMemo(() => buildInsights(state, invoiceViews, recon, today), [state, invoiceViews, recon, today]);
  const urgent = items.filter((i) => i.tone === "danger" || i.tone === "warning").length;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" aria-label={`Notifications${urgent ? `, ${urgent} need attention` : ""}`} className="relative">
          <Bell />
          {urgent > 0 && <span className="absolute right-2 top-2 size-2 rounded-full bg-primary ring-2 ring-background animate-pulse-dot" />}
        </Button>
      </PopoverTrigger>
      <PopoverContent>
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <p className="text-sm font-medium">Notifications</p>
          <span className="text-[11px] text-muted-foreground">Rule-based · computed from your data</span>
        </div>
        {items.length === 0 ? (
          <div className="flex flex-col items-center gap-2 px-4 py-10 text-center text-sm text-muted-foreground">
            <CheckCheck className="size-5 text-primary" />
            You&apos;re all caught up.
          </div>
        ) : (
          <ul className="max-h-96 divide-y divide-border overflow-y-auto">
            {items.map((n) => (
              <li key={n.id}>
                <Link href={n.href} onClick={() => setOpen(false)} className="flex gap-3 px-4 py-3 transition-colors hover:bg-surface-2">
                  <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", toneDot[n.tone])} />
                  <span className="min-w-0">
                    <span className="block text-[13px] font-medium leading-snug">{n.title}</span>
                    <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">{n.body}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </PopoverContent>
    </Popover>
  );
}
