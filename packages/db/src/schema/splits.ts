import { pgTable, uuid, integer, varchar, timestamp } from "drizzle-orm/pg-core";
import { bookings } from "./bookings.js";
import { users } from "./users.js";

export const bookingPaymentSplits = pgTable("booking_payment_splits", {
  id: uuid("id").primaryKey().defaultRandom(),
  bookingId: uuid("booking_id").notNull().references(() => bookings.id, { onDelete: "cascade" }),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "restrict" }),
  shareAmountPence: integer("share_amount_pence").notNull(),
  status: varchar("status", { length: 32 }).notNull().default("pending"),
  stripePaymentIntentId: varchar("stripe_payment_intent_id", { length: 255 }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
