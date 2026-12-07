"use client";

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatMoney } from "@/lib/money";
import type { MonthlyPoint } from "@/services/finance";

function ChartTooltip({ active, payload, label }: { active?: boolean; payload?: { name: string; value: number; color: string }[]; label?: string }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-md border border-border bg-surface px-3 py-2 text-xs shadow-2xl">
      <p className="mb-1 font-medium">{label}</p>
      {payload.map((p) => (
        <p key={p.name} className="tabular flex items-center gap-2 text-muted-foreground">
          <span className="size-2 rounded-sm" style={{ background: p.color }} />
          {p.name}: <span className="text-foreground">{formatMoney(p.value * 100)}</span>
        </p>
      ))}
    </div>
  );
}

/** Billed vs collected by month. Values are plotted in major units purely for axis display. */
export function RevenueChart({ data, height = 256 }: { data: MonthlyPoint[]; height?: number }) {
  const chartData = data.map((d) => ({
    label: d.label,
    Billed: d.billedMinor / 100,
    Collected: d.collectedMinor / 100,
  }));
  const summary = data.map((d) => `${d.label}: billed ${formatMoney(d.billedMinor)}, collected ${formatMoney(d.collectedMinor)}`).join("; ");

  return (
    <div className="w-full" style={{ height }} role="img" aria-label={`Billed versus collected by month. ${summary}`}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={chartData} barGap={4} margin={{ top: 8, right: 4, left: -8, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke="rgb(38 42 38)" strokeDasharray="3 3" />
          <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: "rgb(140 146 138)", fontSize: 12 }} />
          <YAxis
            tickLine={false}
            axisLine={false}
            width={52}
            tick={{ fill: "rgb(140 146 138)", fontSize: 12 }}
            tickFormatter={(v: number) => formatMoney(v * 100, { compact: true })}
          />
          <Tooltip cursor={{ fill: "rgb(255 255 255 / 0.03)" }} content={<ChartTooltip />} />
          <Bar dataKey="Billed" fill="rgb(70 76 70)" radius={[4, 4, 0, 0]} maxBarSize={28} />
          <Bar dataKey="Collected" fill="rgb(198 255 61)" radius={[4, 4, 0, 0]} maxBarSize={28} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function ChartLegend() {
  return (
    <div className="flex items-center gap-4 text-xs text-muted-foreground">
      <span className="flex items-center gap-1.5">
        <span className="size-2 rounded-sm bg-[rgb(70_76_70)]" /> Billed
      </span>
      <span className="flex items-center gap-1.5">
        <span className="size-2 rounded-sm bg-primary" /> Collected
      </span>
    </div>
  );
}
