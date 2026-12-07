import type {
  AuditLog,
  Business,
  Customer,
  Invoice,
  InvoiceItem,
  Payment,
  ReconciliationMatch,
  WorkspaceState,
} from "@/types";

/**
 * DEMO DATA — fictional business, customers and transactions.
 * Nothing here is real. The workspace is pinned to DEMO_TODAY (see lib/dates.ts).
 */

export const DEMO_BUSINESS: Business = {
  name: "Kestrel Creative Studio",
  currency: "USD",
  defaultTaxBps: 750,
  paymentTermsDays: 14,
  email: "billing@kestrel.example",
};

const customer = (
  id: string,
  name: string,
  contactName: string,
  email: string,
  phone: string,
  address: string,
  createdAt: string,
  notes = "",
): Customer => ({ id, name, contactName, email, phone, address, notes, createdAt });

const CUSTOMERS: Customer[] = [
  customer("cus_northwind", "Northwind Logistics Ltd", "Amara Okafor", "amara@northwind.example", "+1 415 555 0142", "88 Harbor Way, Oakland, CA", "2026-03-04", "Monthly retainer client. Pays reliably, usually by bank transfer."),
  customer("cus_brightside", "Brightside Dental Group", "Dr. Lena Park", "accounts@brightside.example", "+1 628 555 0187", "1200 Market St, San Francisco, CA", "2026-04-18"),
  customer("cus_harbor", "Harbor & Pine Cafe", "Tomas Rivera", "tomas@harborpine.example", "+1 510 555 0119", "14 Pine St, Berkeley, CA", "2026-05-02", "Pays by transfer without invoice references."),
  customer("cus_lumen", "Lumen Architects", "Priya Nair", "priya@lumen.example", "+1 415 555 0163", "301 Mission St, San Francisco, CA", "2026-05-21", "Pays retainers in instalments."),
  customer("cus_okonkwo", "Okonkwo Legal Partners", "Chidi Okonkwo", "chidi@okonkwolegal.example", "+1 650 555 0108", "5 Cedar Ave, Palo Alto, CA", "2026-06-10"),
  customer("cus_vertex", "Vertex Fitness Club", "Marcus Webb", "marcus@vertexfit.example", "+1 408 555 0131", "720 Alma St, San Jose, CA", "2026-07-01"),
  customer("cus_solstice", "Solstice Travel Co.", "Sofia Alvarez", "sofia@solstice.example", "+1 925 555 0176", "42 Lakeview Rd, Walnut Creek, CA", "2026-08-12"),
  customer("cus_atlas", "Atlas Print Works", "Dmitri Volkov", "dmitri@atlasprint.example", "+1 707 555 0154", "9 Foundry Ln, Petaluma, CA", "2026-09-03"),
];

let itemSeq = 0;
const item = (description: string, quantity: number, unitPriceMinor: number): InvoiceItem => ({
  id: `itm_${++itemSeq}`,
  description,
  quantity,
  unitPriceMinor,
});

const invoice = (
  number: string,
  customerId: string,
  issueDate: string,
  dueDate: string,
  items: InvoiceItem[],
  taxRateBps: number,
  status: Invoice["status"] = "issued",
  notes = "",
): Invoice => ({
  id: `inv_${number.toLowerCase().replace("-", "")}`,
  number,
  customerId,
  status,
  issueDate,
  dueDate,
  taxRateBps,
  items,
  notes,
  createdAt: issueDate,
});

const INVOICES: Invoice[] = [
  invoice("INV-1001", "cus_northwind", "2026-07-06", "2026-07-20", [item("Brand strategy workshop", 1, 480000)], 0),
  invoice("INV-1002", "cus_brightside", "2026-07-20", "2026-08-03", [item("Website redesign", 1, 1250000)], 750),
  invoice("INV-1003", "cus_harbor", "2026-08-03", "2026-08-17", [item("Menu design", 1, 180000), item("Print collateral", 2, 45000)], 0),
  invoice("INV-1004", "cus_lumen", "2026-08-17", "2026-08-31", [item("Design retainer — August", 1, 600000)], 0),
  invoice("INV-1005", "cus_okonkwo", "2026-09-01", "2026-09-15", [item("Brand identity system", 1, 920000)], 750),
  invoice("INV-1006", "cus_vertex", "2026-09-14", "2026-09-28", [item("Campaign production", 1, 740000)], 0, "issued", "Deposit received; balance outstanding."),
  invoice("INV-1007", "cus_northwind", "2026-10-01", "2026-10-15", [item("Design retainer — October", 1, 600000), item("Social media assets", 10, 12000)], 0),
  invoice("INV-1008", "cus_solstice", "2026-10-12", "2026-10-26", [item("Landing page build", 1, 550000)], 750),
  invoice("INV-1009", "cus_atlas", "2026-10-20", "2026-11-03", [item("Packaging mockups", 3, 110000)], 0),
  invoice("INV-1010", "cus_brightside", "2026-11-03", "2026-11-17", [item("SEO audit", 1, 320000), item("Monthly reporting", 2, 60000)], 750),
  invoice("INV-1011", "cus_harbor", "2026-11-10", "2026-11-24", [item("Seasonal campaign", 1, 240000)], 0),
  invoice("INV-1012", "cus_lumen", "2026-11-15", "2026-11-29", [item("Design retainer — November", 1, 600000)], 0),
  invoice("INV-1013", "cus_okonkwo", "2026-11-24", "2026-12-08", [item("Client portal design", 1, 410000)], 750),
  invoice("INV-1014", "cus_northwind", "2026-12-01", "2026-12-15", [item("Design retainer — December", 1, 600000)], 0),
  invoice("INV-1015", "cus_vertex", "2026-12-03", "2026-12-17", [item("Spring campaign concept", 1, 350000)], 0, "draft", "Draft — awaiting scope sign-off."),
  invoice("INV-1016", "cus_solstice", "2026-11-28", "2026-12-12", [item("Social content package", 1, 280000)], 0),
];

const payment = (
  id: string,
  reference: string,
  payerName: string,
  customerId: string | null,
  invoiceId: string | null,
  amountMinor: number,
  method: Payment["method"],
  receivedAt: string,
  opts: Partial<Pick<Payment, "status" | "source" | "narration">> = {},
): Payment => ({
  id,
  reference,
  payerName,
  customerId,
  invoiceId,
  amountMinor,
  method,
  status: opts.status ?? "completed",
  receivedAt,
  source: opts.source ?? "bank_feed",
  narration: opts.narration ?? "",
});

const PAYMENTS: Payment[] = [
  // Applied (matched) payments
  payment("pay_001", "INV-1001 brand workshop", "Northwind Logistics", "cus_northwind", "inv_inv1001", 480000, "bank_transfer", "2026-07-18"),
  payment("pay_002", "INV-1002", "Brightside Dental Group", "cus_brightside", "inv_inv1002", 1343750, "bank_transfer", "2026-08-01"),
  payment("pay_003", "Harbor Pine inv 1003", "Harbor & Pine Cafe", "cus_harbor", "inv_inv1003", 270000, "card", "2026-08-15"),
  payment("pay_004", "INV-1004 Aug retainer", "Lumen Architects", "cus_lumen", "inv_inv1004", 600000, "bank_transfer", "2026-08-29"),
  payment("pay_005", "INV-1005", "Okonkwo Legal Partners", "cus_okonkwo", "inv_inv1005", 989000, "cheque", "2026-09-12"),
  payment("pay_006", "Vertex deposit INV-1006", "Vertex Fitness Club", "cus_vertex", "inv_inv1006", 300000, "bank_transfer", "2026-09-30", { narration: "50% deposit" }),
  payment("pay_007", "INV-1007 Oct retainer", "Northwind Logistics", "cus_northwind", "inv_inv1007", 720000, "bank_transfer", "2026-10-14"),
  payment("pay_013", "Card payment — Stripe", "Solstice Travel Co.", "cus_solstice", "inv_inv1016", 280000, "card", "2026-12-06", { status: "pending", narration: "Card authorised, awaiting settlement." }),

  // Unmatched — these drive the reconciliation demo
  payment("pay_008", "INV-1010 SEO audit + reporting", "Brightside Dental Group", null, null, 473000, "bank_transfer", "2026-11-20"),
  payment("pay_009", "Transfer 4471", "HARBOR PINE CAFE", null, null, 240000, "bank_transfer", "2026-11-26"),
  payment("pay_010", "Lumen Arch retainer part 1", "Lumen Architects", null, null, 250000, "bank_transfer", "2026-12-02"),
  payment("pay_011", "Transfer", "J. Smith", null, null, 125000, "bank_transfer", "2026-12-05", { narration: "No reference supplied." }),
  payment("pay_012", "VERTEX FIT CLUB BAL", "Vertex Fitness Club", null, null, 440000, "bank_transfer", "2026-12-06"),
];

const matchedHistory: ReconciliationMatch[] = PAYMENTS.filter((p) => p.invoiceId).map((p, i) => ({
  id: `mat_seed_${i + 1}`,
  paymentId: p.id,
  invoiceId: p.invoiceId!,
  kind: p.amountMinor > 0 ? "exact" : "possible",
  score: 100,
  reasons: ["Seeded demo record — matched before this session."],
  decision: "confirmed",
  decidedAt: `${p.receivedAt}T10:00:00Z`,
  decidedBy: "Demo Operator",
}));

const audit = (n: number, at: string, action: string, entityType: AuditLog["entityType"], entityId: string, summary: string): AuditLog => ({
  id: `aud_seed_${n}`,
  at,
  actor: "Demo Operator",
  action,
  entityType,
  entityId,
  summary,
});

const AUDIT: AuditLog[] = [
  audit(1, "2026-12-06T09:12:00Z", "payment.received", "payment", "pay_012", "Bank feed: $4,400.00 from Vertex Fitness Club needs review"),
  audit(2, "2026-12-05T16:40:00Z", "payment.received", "payment", "pay_011", "Bank feed: $1,250.00 from J. Smith — no reference"),
  audit(3, "2026-12-03T11:05:00Z", "invoice.created", "invoice", "inv_inv1015", "Draft invoice INV-1015 created for Vertex Fitness Club"),
  audit(4, "2026-12-02T14:22:00Z", "payment.received", "payment", "pay_010", "Bank feed: $2,500.00 from Lumen Architects — partial retainer"),
  audit(5, "2026-12-01T09:00:00Z", "invoice.sent", "invoice", "inv_inv1014", "INV-1014 issued to Northwind Logistics Ltd"),
  audit(6, "2026-10-14T10:00:00Z", "match.confirmed", "match", "mat_seed_7", "Matched $7,200.00 to INV-1007 (exact)"),
];

export function createSeedState(): WorkspaceState {
  return {
    business: { ...DEMO_BUSINESS },
    customers: CUSTOMERS.map((c) => ({ ...c })),
    invoices: INVOICES.map((i) => ({ ...i, items: i.items.map((it) => ({ ...it })) })),
    payments: PAYMENTS.map((p) => ({ ...p })),
    matches: matchedHistory.map((m) => ({ ...m })),
    auditLogs: AUDIT.map((a) => ({ ...a })),
    agentRuns: [],
  };
}
