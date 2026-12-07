import * as React from "react";
import { cn } from "@/lib/utils";

export function StatCard({
  label,
  value,
  sub,
  icon,
  tone = "default",
  className,
  style,
}: {
  label: string;
  value: string;
  sub?: React.ReactNode;
  icon?: React.ReactNode;
  tone?: "default" | "primary" | "danger" | "warning";
  className?: string;
  style?: React.CSSProperties;
}) {
  return (
    <div
      style={style}
      className={cn(
        "group relative overflow-hidden rounded-lg border border-border bg-surface p-5 shadow-card animate-fade-up transition-colors hover:border-muted-foreground/30",
        tone === "primary" && "border-primary/25 bg-gradient-to-br from-primary/[0.09] to-surface",
        className,
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-medium text-muted-foreground">{label}</p>
        {icon && (
          <span
            className={cn(
              "flex size-7 items-center justify-center rounded-md bg-surface-2 text-muted-foreground [&_svg]:size-3.5",
              tone === "primary" && "bg-primary/15 text-primary",
              tone === "danger" && "bg-danger/15 text-danger",
              tone === "warning" && "bg-warning/15 text-warning",
            )}
          >
            {icon}
          </span>
        )}
      </div>
      <p className="tabular mt-3 text-[26px] font-semibold leading-none tracking-tight">{value}</p>
      {sub && <div className="mt-2 text-xs text-muted-foreground">{sub}</div>}
    </div>
  );
}
