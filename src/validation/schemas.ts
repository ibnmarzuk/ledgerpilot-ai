import { z } from "zod";
import { CURRENCY_CODES } from "@/lib/currencies";
import { parseMoneyToMinor } from "@/lib/money";

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use a valid date");

const trimmed = (label: string, max = 200) =>
  z.string().trim().min(1, `${label} is required`).max(max, `${label} is too long`);

export const customerSchema = z.object({
  name: trimmed("Company / customer name", 120),
  contactName: z.string().trim().max(120).default(""),
  email: z.string().trim().email("Enter a valid email address"),
  phone: z.string().trim().max(40).default(""),
  address: z.string().trim().max(240).default(""),
  notes: z.string().trim().max(1000).default(""),
});
export type CustomerInput = z.infer<typeof customerSchema>;

export const invoiceItemSchema = z.object({
  description: trimmed("Description", 200),
  quantity: z.number().int("Quantity must be a whole number").min(1, "Quantity must be at least 1").max(100_000),
  unitPriceMinor: z.number().int().min(0, "Price cannot be negative").max(1_000_000_000_00),
});

export const invoiceSchema = z
  .object({
    customerId: z.string().min(1, "Select a customer"),
    issueDate: isoDate,
    dueDate: isoDate,
    taxRateBps: z.number().int().min(0).max(10_000),
    notes: z.string().trim().max(1000).default(""),
    items: z.array(invoiceItemSchema).min(1, "Add at least one line item").max(50),
    status: z.enum(["draft", "issued"]),
  })
  .refine((v) => v.dueDate >= v.issueDate, { path: ["dueDate"], message: "Due date cannot be before the issue date" })
  .refine((v) => v.items.some((i) => i.unitPriceMinor * i.quantity > 0), {
    path: ["items"],
    message: "Invoice total must be greater than zero",
  });
export type InvoiceInput = z.infer<typeof invoiceSchema>;

export const paymentMethodSchema = z.enum(["bank_transfer", "card", "cash", "cheque", "wallet"]);

export const paymentSchema = z.object({
  payerName: trimmed("Payer name", 120),
  reference: z.string().trim().max(200).default(""),
  amountMinor: z.number().int().min(1, "Amount must be greater than zero").max(1_000_000_000_00),
  method: paymentMethodSchema,
  status: z.enum(["completed", "pending", "failed"]),
  receivedAt: isoDate,
  narration: z.string().trim().max(500).default(""),
  customerId: z.string().nullable().default(null),
  invoiceId: z.string().nullable().default(null),
  source: z.enum(["manual", "receipt", "bank_feed"]).default("manual"),
});
export type PaymentInput = z.infer<typeof paymentSchema>;

export const settingsSchema = z.object({
  name: trimmed("Business name", 120),
  email: z.string().trim().email("Enter a valid email address"),
  defaultTaxBps: z.number().int().min(0).max(10_000),
  paymentTermsDays: z.number().int().min(0).max(365),
  currency: z.enum(CURRENCY_CODES, { message: "Choose a supported currency" }),
});
export type SettingsInput = z.infer<typeof settingsSchema>;

/** API: Finance Agent request (client sends deterministic facts computed from its data). */
export const agentRequestSchema = z.object({
  question: z.string().trim().min(1).max(500),
  intent: z.string().max(50),
  facts: z.string().max(8000),
});

/** API: structured output we accept back from receipt extraction. */
export const extractedReceiptSchema = z.object({
  payerName: z.string().nullable(),
  amount: z.number().nullable(),
  currency: z.string().nullable(),
  date: z.string().nullable(),
  reference: z.string().nullable(),
  paymentMethod: z.string().nullable(),
  confidence: z.number().min(0).max(1).nullable(),
});
export type ExtractedReceipt = z.infer<typeof extractedReceiptSchema>;

/** Convenience for forms: collect zod issues into a flat { path: message } map. */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".");
    if (!(key in out)) out[key] = issue.message;
  }
  return out;
}

export { parseMoneyToMinor };
