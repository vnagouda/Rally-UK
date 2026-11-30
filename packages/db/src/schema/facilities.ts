import { pgTable, uuid, integer, varchar, timestamp } from "drizzle-orm/pg-core";
import { venues } from "./venues.js";

export const facilities = pgTable("facilities", {
  id: uuid("id").primaryKey().defaultRandom(),
  venueId: uuid("venue_id").notNull().references(() => venues.id, { onDelete: "cascade" }),
  sportId: varchar("sport_id", { length: 32 }).notNull(),
  name: varchar("name", { length: 100 }).notNull(),
  number: integer("number").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
