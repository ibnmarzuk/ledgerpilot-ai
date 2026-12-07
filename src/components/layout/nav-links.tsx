"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Shield } from "lucide-react";
import { navItems, type NavItem } from "@/config/site";
import { useCapabilities } from "@/lib/use-capabilities";
import { cn } from "@/lib/utils";
import { useReconciliation, useWorkspace } from "@/features/workspace/store";
import { summarize } from "@/services/finance";

export function NavLinks({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  const { state, today } = useWorkspace();
  const recon = useReconciliation();
  const { caps } = useCapabilities();
  const items: NavItem[] = caps?.isAdmin ? [...navItems, { href: "/admin", label: "Admin", icon: Shield, group: "Account" }] : navItems;

  const badges: Record<string, number> = {
    "/reconciliation": recon.suggestions.length + recon.unmatched.length,
    "/invoices": summarize(state, today).overdueCount,
  };

  const groups = ["Workspace", "Money", "Account"] as const;

  return (
    <nav aria-label="Main" className="space-y-6">
      {groups.map((group) => (
        <div key={group}>
          <p className="mb-2 px-3 text-[10px] font-medium uppercase tracking-[0.14em] text-muted-foreground/70">{group}</p>
          <ul className="space-y-0.5">
            {items
              .filter((n) => n.group === group)
              .map((item) => {
                const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
                const badge = badges[item.href];
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={onNavigate}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "group relative flex items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors",
                        active ? "bg-surface-2 text-foreground" : "text-muted-foreground hover:bg-surface-2/60 hover:text-foreground",
                      )}
                    >
                      {active && <span aria-hidden className="absolute -left-4 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r-full bg-primary" />}
                      <item.icon className={cn("size-4 transition-colors", active ? "text-primary" : "group-hover:text-foreground")} />
                      <span className="flex-1">{item.label}</span>
                      {badge ? (
                        <span
                          className={cn(
                            "tabular rounded-full px-1.5 text-[10px] font-semibold leading-4",
                            item.href === "/invoices" ? "bg-danger/15 text-danger" : "bg-primary/15 text-primary",
                          )}
                          aria-label={`${badge} items need attention`}
                        >
                          {badge}
                        </span>
                      ) : null}
                    </Link>
                  </li>
                );
              })}
          </ul>
        </div>
      ))}
    </nav>
  );
}
