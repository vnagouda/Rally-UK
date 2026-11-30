import { pgTable, uuid, boolean, integer, timestamp } from "drizzle-orm/pg-core";
import { clubs } from "./clubs.js";

export const clubSettings = pgTable("club_settings", {
  clubId: uuid("club_id").primaryKey().references(() => clubs.id, { onDelete: "cascade" }),
  guestBookingEnabled: boolean("guest_booking_enabled").notNull().default(true),
  maxAdvanceBookingDays: integer("max_advance_booking_days").notNull().default(14),
  cancellationGraceMinutes: integer("cancellation_grace_minutes").notNull().default(15),
  platformInventoryOnly: boolean("platform_inventory_only").notNull().default(false),
  rebookedSlotRefund: boolean("rebooked_slot_refund").notNull().default(true),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
