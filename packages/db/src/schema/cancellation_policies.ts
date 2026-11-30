import { pgTable, uuid, integer, timestamp } from "drizzle-orm/pg-core";
import { clubs } from "./clubs.js";

export const cancellationPolicies = pgTable("cancellation_policies", {
  id: uuid("id").primaryKey().defaultRandom(),
  clubId: uuid("club_id").notNull().references(() => clubs.id, { onDelete: "cascade" }),
  hoursBeforeStart: integer("hours_before_start").notNull(),
  refundPercentage: integer("refund_percentage").notNull(),
  graceMinutes: integer("grace_minutes").notNull().default(15),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
