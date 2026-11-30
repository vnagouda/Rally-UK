import { pgTable, uuid, integer, varchar, timestamp } from "drizzle-orm/pg-core";
import { clubs } from "./clubs.js";
import { users } from "./users.js";
import { bookings } from "./bookings.js";

export const payments = pgTable("payments", {
  id: uuid("id").primaryKey().defaultRandom(),
  clubId: uuid("club_id").notNull().references(() => clubs.id, { onDelete: "cascade" }),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "restrict" }),
  bookingId: uuid("booking_id").references(() => bookings.id, { onDelete: "set null" }),
  stripePaymentIntentId: varchar("stripe_payment_intent_id", { length: 128 }).notNull().unique(),
  amountPence: integer("amount_pence").notNull(),
  currency: varchar("currency", { length: 3 }).notNull().default("GBP"),
  status: varchar("status", { length: 32 }).notNull().default("processing"),
  purpose: varchar("purpose", { length: 32 }).notNull().default("booking_fee"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
