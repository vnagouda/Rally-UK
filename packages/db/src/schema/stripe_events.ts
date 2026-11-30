import { pgTable, varchar, timestamp } from "drizzle-orm/pg-core";
import { jsonb } from "drizzle-orm/pg-core/columns/jsonb";
import { text } from "drizzle-orm/pg-core/columns/text";

export const stripeEvents = pgTable("stripe_events", {
  id: varchar("id", { length: 128 }).primaryKey(),
  type: varchar("type", { length: 100 }).notNull(),
  account: varchar("account", { length: 100 }),
  payload: jsonb("payload").notNull(),
  receivedAt: timestamp("received_at", { withTimezone: true }).notNull().defaultNow(),
  processedAt: timestamp("processed_at", { withTimezone: true }),
  error: text("error"),
});
