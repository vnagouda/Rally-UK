import { pgTable, uuid, varchar, timestamp } from "drizzle-orm/pg-core";
import { clubs } from "./clubs.js";
import { users } from "./users.js";
import { membershipTiers } from "./membership_tiers.js";

export const memberships = pgTable("memberships", {
  id: uuid("id").primaryKey().defaultRandom(),
  clubId: uuid("club_id").notNull().references(() => clubs.id, { onDelete: "cascade" }),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  tierId: uuid("tier_id").notNull().references(() => membershipTiers.id, { onDelete: "restrict" }),
  status: varchar("status", { length: 32 }).notNull().default("active"),
  validFrom: timestamp("valid_from", { withTimezone: true }).notNull(),
  validUntil: timestamp("valid_until", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
