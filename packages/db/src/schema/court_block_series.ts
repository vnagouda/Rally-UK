import { pgTable, uuid, timestamp } from "drizzle-orm/pg-core";
import { text } from "drizzle-orm/pg-core/columns/text";
import { clubs } from "./clubs.js";
import { facilities } from "./facilities.js";

export const courtBlockSeries = pgTable("court_block_series", {
  id: uuid("id").primaryKey().defaultRandom(),
  clubId: uuid("club_id").notNull().references(() => clubs.id, { onDelete: "cascade" }),
  facilityId: uuid("facility_id").notNull().references(() => facilities.id, { onDelete: "cascade" }),
  recurrenceRule: text("recurrence_rule").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
