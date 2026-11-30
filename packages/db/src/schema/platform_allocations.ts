import { pgTable, uuid, varchar, integer, time, timestamp } from "drizzle-orm/pg-core";
import { clubs } from "./clubs.js";
import { facilities } from "./facilities.js";

export const platformAllocations = pgTable("platform_allocations", {
  id: uuid("id").primaryKey().defaultRandom(),
  clubId: uuid("club_id").notNull().references(() => clubs.id, { onDelete: "cascade" }),
  facilityId: uuid("facility_id").notNull().references(() => facilities.id, { onDelete: "cascade" }),
  platformName: varchar("platform_name", { length: 64 }).notNull().default("rally"),
  dayOfWeek: integer("day_of_week").notNull(),
  startTime: time("start_time").notNull(),
  endTime: time("end_time").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
