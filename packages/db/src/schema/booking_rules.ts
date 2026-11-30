import { pgTable, uuid, varchar, integer, time, timestamp } from "drizzle-orm/pg-core";
import { clubs } from "./clubs.js";

export const bookingRules = pgTable("booking_rules", {
  id: uuid("id").primaryKey().defaultRandom(),
  clubId: uuid("club_id").notNull().references(() => clubs.id, { onDelete: "cascade" }),
  name: varchar("name", { length: 64 }).notNull(),
  audience: varchar("audience", { length: 32 }).notNull().default("member"),
  maxAdvanceDays: integer("max_advance_days").notNull().default(14),
  releaseTimeLocal: time("release_time_local").notNull().default("07:00:00"),
  maxDailyPeakBookings: integer("max_daily_peak_bookings").notNull().default(2),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
