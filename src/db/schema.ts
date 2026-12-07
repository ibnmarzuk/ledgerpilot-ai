import { relations, sql } from "drizzle-orm";
import {
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

/**
 * LedgerPilot relational schema.
 *
 * Conventions
 *  - Every tenant-owned table carries `business_id` (multi-tenant ownership).
 *  - Money is stored as INTEGER MINOR UNITS (cents) in `*_minor` columns.
 *  - Invoice display status (pending / partially_paid / paid / overdue) is DERIVED
 *    from totals, payments and due date — only draft/issued/void is stored.
 *  - A payment is applied to at most one invoice (`payments.invoice_id`).
 */

export const userRole = pgEnum("user_role", ["owner", "admin", "member"]);
export const invoiceStatus = pgEnum("invoice_status", ["draft", "issued", "void"]);
export const paymentMethod = pgEnum("payment_method", ["bank_transfer", "card", "cash", "cheque", "wallet"]);
export const paymentStatus = pgEnum("payment_status", ["completed", "pending", "failed"]);
export const paymentSource = pgEnum("payment_source", ["manual", "receipt", "bank_feed"]);
export const documentKind = pgEnum("document_kind", ["receipt", "invoice_pdf", "bank_statement", "other"]);
export const extractionStatus = pgEnum("extraction_status", ["not_requested", "pending", "extracted", "failed"]);
export const matchKind = pgEnum("match_kind", ["exact", "possible", "partial"]);
export const matchStatus = pgEnum("match_status", ["suggested", "confirmed", "rejected"]);
export const agentMode = pgEnum("agent_mode", ["demo", "gemini"]);

const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
};

export const businesses = pgTable("businesses", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: varchar("name", { length: 160 }).notNull(),
  email: varchar("email", { length: 255 }),
  currency: varchar("currency", { length: 3 }).notNull().default("USD"),
  defaultTaxBps: integer("default_tax_bps").notNull().default(0),
  paymentTermsDays: integer("payment_terms_days").notNull().default(14),
  ...timestamps,
});

export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    businessId: uuid("business_id").notNull().references(() => businesses.id, { onDelete: "cascade" }),
    clerkUserId: varchar("clerk_user_id", { length: 128 }).notNull(),
    email: varchar("email", { length: 255 }).notNull(),
    name: varchar("name", { length: 160 }),
    role: userRole("role").notNull().default("member"),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("users_clerk_user_id_uq").on(t.clerkUserId),
    uniqueIndex("users_email_uq").on(t.email),
    index("users_business_idx").on(t.businessId),
  ],
);

export const customers = pgTable(
  "customers",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    businessId: uuid("business_id").notNull().references(() => businesses.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 160 }).notNull(),
    contactName: varchar("contact_name", { length: 160 }),
    email: varchar("email", { length: 255 }),
    phone: varchar("phone", { length: 40 }),
    address: text("address"),
    notes: text("notes"),
    ...timestamps,
  },
  (t) => [index("customers_business_name_idx").on(t.businessId, t.name)],
);

export const invoices = pgTable(
  "invoices",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    businessId: uuid("business_id").notNull().references(() => businesses.id, { onDelete: "cascade" }),
    customerId: uuid("customer_id").notNull().references(() => customers.id, { onDelete: "restrict" }),
    number: varchar("number", { length: 32 }).notNull(),
    status: invoiceStatus("status").notNull().default("draft"),
    issueDate: date("issue_date", { mode: "string" }).notNull(),
    dueDate: date("due_date", { mode: "string" }).notNull(),
    currency: varchar("currency", { length: 3 }).notNull().default("USD"),
    taxRateBps: integer("tax_rate_bps").notNull().default(0),
    // Snapshotted at write time from the line items so list queries stay cheap.
    subtotalMinor: integer("subtotal_minor").notNull(),
    taxMinor: integer("tax_minor").notNull(),
    totalMinor: integer("total_minor").notNull(),
    notes: text("notes"),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("invoices_business_number_uq").on(t.businessId, t.number),
    index("invoices_business_status_due_idx").on(t.businessId, t.status, t.dueDate),
    index("invoices_customer_idx").on(t.customerId),
  ],
);

export const invoiceItems = pgTable(
  "invoice_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    invoiceId: uuid("invoice_id").notNull().references(() => invoices.id, { onDelete: "cascade" }),
    position: integer("position").notNull().default(0),
    description: varchar("description", { length: 255 }).notNull(),
    quantity: integer("quantity").notNull().default(1),
    unitPriceMinor: integer("unit_price_minor").notNull(),
    lineTotalMinor: integer("line_total_minor").notNull(),
  },
  (t) => [index("invoice_items_invoice_idx").on(t.invoiceId, t.position)],
);

export const documents = pgTable(
  "documents",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    businessId: uuid("business_id").notNull().references(() => businesses.id, { onDelete: "cascade" }),
    uploadedBy: uuid("uploaded_by").references(() => users.id, { onDelete: "set null" }),
    kind: documentKind("kind").notNull().default("receipt"),
    fileName: varchar("file_name", { length: 255 }).notNull(),
    mimeType: varchar("mime_type", { length: 100 }).notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    storageKey: text("storage_key").notNull(),
    extractionStatus: extractionStatus("extraction_status").notNull().default("not_requested"),
    // AI-extracted DRAFT fields — never trusted until a human confirms a payment.
    extractedJson: jsonb("extracted_json"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("documents_business_idx").on(t.businessId, t.createdAt)],
);

export const payments = pgTable(
  "payments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    businessId: uuid("business_id").notNull().references(() => businesses.id, { onDelete: "cascade" }),
    customerId: uuid("customer_id").references(() => customers.id, { onDelete: "set null" }),
    invoiceId: uuid("invoice_id").references(() => invoices.id, { onDelete: "set null" }),
    documentId: uuid("document_id").references(() => documents.id, { onDelete: "set null" }),
    reference: varchar("reference", { length: 255 }),
    payerName: varchar("payer_name", { length: 160 }).notNull(),
    amountMinor: integer("amount_minor").notNull(),
    currency: varchar("currency", { length: 3 }).notNull().default("USD"),
    method: paymentMethod("method").notNull().default("bank_transfer"),
    status: paymentStatus("status").notNull().default("completed"),
    source: paymentSource("source").notNull().default("manual"),
    receivedAt: date("received_at", { mode: "string" }).notNull(),
    narration: text("narration"),
    ...timestamps,
  },
  (t) => [
    index("payments_business_received_idx").on(t.businessId, t.receivedAt),
    index("payments_invoice_idx").on(t.invoiceId),
    index("payments_customer_idx").on(t.customerId),
    // Fast "unmatched payments" queue.
    index("payments_unmatched_idx").on(t.businessId).where(sql`${t.invoiceId} IS NULL`),
  ],
);

export const reconciliationMatches = pgTable(
  "reconciliation_matches",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    businessId: uuid("business_id").notNull().references(() => businesses.id, { onDelete: "cascade" }),
    paymentId: uuid("payment_id").notNull().references(() => payments.id, { onDelete: "cascade" }),
    invoiceId: uuid("invoice_id").notNull().references(() => invoices.id, { onDelete: "cascade" }),
    kind: matchKind("kind").notNull(),
    score: integer("score").notNull(),
    // Explainability: the deterministic signals that produced the suggestion.
    reasons: jsonb("reasons").$type<string[]>().notNull().default([]),
    status: matchStatus("status").notNull().default("suggested"),
    decidedBy: uuid("decided_by").references(() => users.id, { onDelete: "set null" }),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("recon_payment_invoice_uq").on(t.paymentId, t.invoiceId),
    index("recon_business_status_idx").on(t.businessId, t.status),
  ],
);

export const agentRuns = pgTable(
  "agent_runs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    businessId: uuid("business_id").notNull().references(() => businesses.id, { onDelete: "cascade" }),
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    question: text("question").notNull(),
    intent: varchar("intent", { length: 50 }).notNull(),
    answer: text("answer").notNull(),
    facts: text("facts"),
    mode: agentMode("mode").notNull().default("demo"),
    model: varchar("model", { length: 80 }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("agent_runs_business_idx").on(t.businessId, t.createdAt)],
);

export const auditLogs = pgTable(
  "audit_logs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    businessId: uuid("business_id").notNull().references(() => businesses.id, { onDelete: "cascade" }),
    actorUserId: uuid("actor_user_id").references(() => users.id, { onDelete: "set null" }),
    action: varchar("action", { length: 60 }).notNull(),
    entityType: varchar("entity_type", { length: 40 }).notNull(),
    entityId: varchar("entity_id", { length: 64 }).notNull(),
    summary: text("summary").notNull(),
    metadata: jsonb("metadata"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("audit_business_created_idx").on(t.businessId, t.createdAt),
    index("audit_entity_idx").on(t.entityType, t.entityId),
  ],
);

/* Relations (for Drizzle's relational query API) */

export const businessesRelations = relations(businesses, ({ many }) => ({
  users: many(users),
  customers: many(customers),
  invoices: many(invoices),
  payments: many(payments),
}));

export const customersRelations = relations(customers, ({ one, many }) => ({
  business: one(businesses, { fields: [customers.businessId], references: [businesses.id] }),
  invoices: many(invoices),
  payments: many(payments),
}));

export const invoicesRelations = relations(invoices, ({ one, many }) => ({
  business: one(businesses, { fields: [invoices.businessId], references: [businesses.id] }),
  customer: one(customers, { fields: [invoices.customerId], references: [customers.id] }),
  items: many(invoiceItems),
  payments: many(payments),
  matches: many(reconciliationMatches),
}));

export const invoiceItemsRelations = relations(invoiceItems, ({ one }) => ({
  invoice: one(invoices, { fields: [invoiceItems.invoiceId], references: [invoices.id] }),
}));

export const paymentsRelations = relations(payments, ({ one, many }) => ({
  business: one(businesses, { fields: [payments.businessId], references: [businesses.id] }),
  customer: one(customers, { fields: [payments.customerId], references: [customers.id] }),
  invoice: one(invoices, { fields: [payments.invoiceId], references: [invoices.id] }),
  document: one(documents, { fields: [payments.documentId], references: [documents.id] }),
  matches: many(reconciliationMatches),
}));

export const reconciliationMatchesRelations = relations(reconciliationMatches, ({ one }) => ({
  payment: one(payments, { fields: [reconciliationMatches.paymentId], references: [payments.id] }),
  invoice: one(invoices, { fields: [reconciliationMatches.invoiceId], references: [invoices.id] }),
}));
