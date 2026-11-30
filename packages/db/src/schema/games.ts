import { pgTable, uuid, integer, varchar, timestamp } from "drizzle-orm/pg-core";
import { clubs } from "./clubs.js";
import { bookings } from "./bookings.js";
import { users } from "./users.js";

export const games = pgTable("games", {
  id: uuid("id").primaryKey().defaultRandom(),
  clubId: uuid("club_id").notNull().references(() => clubs.id, { onDelete: "cascade" }),
  // R-GAME-1: No game without a confirmed booking — games.booking_id NOT NULL UNIQUE
  bookingId: uuid("booking_id").notNull().unique().references(() => bookings.id, { onDelete: "cascade" }),
  hostUserId: uuid("host_user_id").notNull().references(() => users.id, { onDelete: "restrict" }),
  status: varchar("status", { length: 32 }).notNull().default("open"),
  joinMode: varchar("join_mode", { length: 32 }).notNull().default("open"),
  visibility: varchar("visibility", { length: 32 }).notNull().default("public"),
  maxParticipants: integer("max_participants").notNull().default(4),
  minLevel: integer("min_level").notNull().default(1),
  maxLevel: integer("max_level").notNull().default(7),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
