import { pgTable, uuid, integer, varchar, boolean, timestamp } from "drizzle-orm/pg-core";
import { jsonb } from "drizzle-orm/pg-core/columns/jsonb";
import { text } from "drizzle-orm/pg-core/columns/text";
import { clubs } from "./clubs.js";
import { facilities } from "./facilities.js";
import { users } from "./users.js";

export const bookings = pgTable("bookings", {
  id: uuid("id").primaryKey().defaultRandom(),
  clubId: uuid("club_id").notNull().references(() => clubs.id, { onDelete: "cascade" }),
  facilityId: uuid("facility_id").notNull().references(() => facilities.id, { onDelete: "restrict" }),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "restrict" }),
  startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
  endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
  status: varchar("status", { length: 32 }).notNull().default("pending_payment"),
  courtFeePence: integer("court_fee_pence").notNull(),
  totalAmountPence: integer("total_amount_pence").notNull(),
  currency: varchar("currency", { length: 3 }).notNull().default("GBP"),
  holdExpiresAt: timestamp("hold_expires_at", { withTimezone: true }),
  priceBreakdown: jsonb("price_breakdown"),
  holdExtended: boolean("hold_extended").notNull().default(false),
  stripePaymentIntentId: varchar("stripe_payment_intent_id", { length: 128 }),
  cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
  cancellationReason: text("cancellation_reason"),
  refundAmountPence: integer("refund_amount_pence").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
