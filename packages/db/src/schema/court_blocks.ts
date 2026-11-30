import { pgTable, uuid, varchar, timestamp } from "drizzle-orm/pg-core";
import { text } from "drizzle-orm/pg-core/columns/text";
import { clubs } from "./clubs.js";
import { facilities } from "./facilities.js";
import { courtBlockSeries } from "./court_block_series.js";

export const courtBlocks = pgTable("court_blocks", {
  id: uuid("id").primaryKey().defaultRandom(),
  clubId: uuid("club_id").notNull().references(() => clubs.id, { onDelete: "cascade" }),
  facilityId: uuid("facility_id").notNull().references(() => facilities.id, { onDelete: "cascade" }),
  seriesId: uuid("series_id").references(() => courtBlockSeries.id, { onDelete: "set null" }),
  startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
  endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
  reason: varchar("reason", { length: 255 }).notNull().default("maintenance"),
  note: text("note"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
