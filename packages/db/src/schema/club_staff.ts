import { pgTable, uuid, varchar, timestamp } from "drizzle-orm/pg-core";
import { clubs } from "./clubs.js";

export const clubStaff = pgTable("club_staff", {
  id: uuid("id").primaryKey().defaultRandom(),
  clubId: uuid("club_id").notNull().references(() => clubs.id, { onDelete: "cascade" }),
  userId: uuid("user_id").notNull(),
  role: varchar("role", { length: 32 }).notNull().default("receptionist"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
