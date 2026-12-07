import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/shared/page-header";
import { getDb } from "@/db";
import { formatMoney } from "@/lib/money";
import { workspaceCounts } from "@/server/admin";
import { authConfigured, sessionIsAdmin } from "@/server/session";

export const metadata: Metadata = { title: "Admin" };
export const dynamic = "force-dynamic";

const fmt = (ms: number | null) => (ms ? new Date(ms).toISOString().slice(0, 16).replace("T", " ") + " UTC" : "—");

export default async function AdminPage() {
  if (!authConfigured() || !(await sessionIsAdmin())) notFound();

  const { clerkClient } = await import("@clerk/nextjs/server");
  const client = await clerkClient();
  const { data: users, totalCount } = await client.users.getUserList({ limit: 100, orderBy: "-created_at" });
  const pending = getDb();
  const counts = pending ? await workspaceCounts(await pending).catch(() => null) : null;

  const rows = users.map((u) => {
    const c = counts?.get(u.id);
    return {
      id: u.id,
      email: u.primaryEmailAddress?.emailAddress ?? u.emailAddresses[0]?.emailAddress ?? "—",
      name: [u.firstName, u.lastName].filter(Boolean).join(" ") || "—",
      admin: u.publicMetadata?.role === "admin",
      createdAt: u.createdAt,
      lastSignInAt: u.lastSignInAt,
      c,
    };
  });
  const withData = rows.filter((r) => r.c && r.c.invoices + r.c.customers + r.c.payments > 0).length;

  return (
    <>
      <PageHeader title="Admin" description="Everyone who has signed up, and how much they are using the platform. You see counts only, never their invoices or customers." />
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        {[
          ["Accounts", String(totalCount)],
          ["With data", String(withData)],
          ["Invoices (all accounts)", String(rows.reduce((n, r) => n + (r.c?.invoices ?? 0), 0))],
        ].map(([label, value]) => (
          <Card key={label}>
            <CardContent className="p-5">
              <p className="text-xs text-muted-foreground">{label}</p>
              <p className="mt-1 text-2xl font-semibold tabular">{value}</p>
            </CardContent>
          </Card>
        ))}
      </div>
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Accounts</CardTitle>
            <CardDescription>Newest first{counts ? "" : " · usage counts are unavailable right now"}</CardDescription>
          </div>
        </CardHeader>
        <CardContent className="overflow-x-auto pt-0">
          <table className="w-full min-w-[720px] text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs text-muted-foreground">
                <th className="py-2 pr-4 font-medium">Account</th>
                <th className="py-2 pr-4 font-medium">Signed up</th>
                <th className="py-2 pr-4 font-medium">Last sign-in</th>
                <th className="py-2 pr-4 text-right font-medium">Customers</th>
                <th className="py-2 pr-4 text-right font-medium">Invoices</th>
                <th className="py-2 pr-4 text-right font-medium">Payments</th>
                <th className="py-2 text-right font-medium">Billed</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className="py-2.5 pr-4">
                    <p className="font-medium">{r.name} {r.admin && <Badge tone="primary">Admin</Badge>}</p>
                    <p className="text-xs text-muted-foreground">{r.email}</p>
                  </td>
                  <td className="py-2.5 pr-4 text-xs text-muted-foreground">{fmt(r.createdAt)}</td>
                  <td className="py-2.5 pr-4 text-xs text-muted-foreground">{fmt(r.lastSignInAt)}</td>
                  <td className="tabular py-2.5 pr-4 text-right">{r.c?.customers ?? "—"}</td>
                  <td className="tabular py-2.5 pr-4 text-right">{r.c?.invoices ?? "—"}</td>
                  <td className="tabular py-2.5 pr-4 text-right">{r.c?.payments ?? "—"}</td>
                  <td className="tabular py-2.5 text-right">{r.c ? formatMoney(r.c.billedMinor, { currency: r.c.currency }) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </>
  );
}
