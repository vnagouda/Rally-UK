import { pgTable, uuid, varchar, timestamp } from "drizzle-orm/pg-core";
import { clubs } from "./clubs.js";

export const venues = pgTable("venues", {
  id: uuid("id").primaryKey().defaultRandom(),
  clubId: uuid("club_id").notNull().references(() => clubs.id, { onDelete: "cascade" }),
  name: varchar("name", { length: 100 }).notNull(),
  addressLine1: varchar("address_line1", { length: 255 }).notNull(),
  postcode: varchar("postcode", { length: 12 }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
