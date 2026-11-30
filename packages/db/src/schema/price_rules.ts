import { pgTable, uuid, varchar, integer, boolean, timestamp } from "drizzle-orm/pg-core";
import { clubs } from "./clubs.js";
import { facilities } from "./facilities.js";
import { membershipTiers } from "./membership_tiers.js";

export const priceRules = pgTable("price_rules", {
  id: uuid("id").primaryKey().defaultRandom(),
  clubId: uuid("club_id").notNull().references(() => clubs.id, { onDelete: "cascade" }),
  facilityId: uuid("facility_id").references(() => facilities.id, { onDelete: "cascade" }),
  tierId: uuid("tier_id").references(() => membershipTiers.id, { onDelete: "cascade" }),
  name: varchar("name", { length: 100 }),
  audience: varchar("audience", { length: 32 }).notNull().default("member"),
  days: varchar("days", { length: 64 }),
  startLocal: varchar("start_local", { length: 8 }),
  endLocal: varchar("end_local", { length: 8 }),
  isPeak: boolean("is_peak").notNull().default(false),
  hourlyRatePence: integer("hourly_rate_pence").notNull(),
  guestFeePence: integer("guest_fee_pence").notNull().default(0),
  priority: integer("priority").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
