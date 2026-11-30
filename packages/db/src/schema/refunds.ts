import { pgTable, uuid, integer, varchar, timestamp } from "drizzle-orm/pg-core";
import { jsonb } from "drizzle-orm/pg-core/columns/jsonb";
import { payments } from "./payments.js";
import { bookings } from "./bookings.js";

export const refunds = pgTable("refunds", {
  id: uuid("id").primaryKey().defaultRandom(),
  paymentId: uuid("payment_id").references(() => payments.id, { onDelete: "set null" }),
  bookingId: uuid("booking_id").references(() => bookings.id, { onDelete: "set null" }),
  stripeRefundId: varchar("stripe_refund_id", { length: 128 }).notNull().unique(),
  amountPence: integer("amount_pence").notNull(),
  currency: varchar("currency", { length: 3 }).notNull().default("GBP"),
  reason: varchar("reason", { length: 64 }).notNull(),
  status: varchar("status", { length: 32 }).notNull().default("succeeded"),
  metadata: jsonb("metadata"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
