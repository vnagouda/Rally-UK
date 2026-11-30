import { pgTable, uuid, varchar, integer, boolean, timestamp } from "drizzle-orm/pg-core";
import { clubs } from "./clubs.js";

export const membershipTiers = pgTable("membership_tiers", {
  id: uuid("id").primaryKey().defaultRandom(),
  clubId: uuid("club_id").notNull().references(() => clubs.id, { onDelete: "cascade" }),
  name: varchar("name", { length: 64 }).notNull(),
  monthlyFeePence: integer("monthly_fee_pence").notNull(),
  annualFeePence: integer("annual_fee_pence").notNull(),
  bookingWindowDays: integer("booking_window_days").notNull().default(14),
  dailyPeakBookingCap: integer("daily_peak_booking_cap").notNull().default(2),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
