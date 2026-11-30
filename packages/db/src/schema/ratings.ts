import { pgTable, uuid, integer, real, varchar, timestamp } from "drizzle-orm/pg-core";
import { users } from "./users.js";

export const userRatings = pgTable("user_ratings", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  sportId: varchar("sport_id", { length: 32 }).notNull().default("badminton"),
  selfAssessedLevel: integer("self_assessed_level").notNull().default(3),
  communityRating: real("community_rating"),
  effectiveLevel: real("effective_level").notNull().default(3.0),
  reliabilityScore: real("reliability_score").notNull().default(1.0),
  ratingsCount: integer("ratings_count").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
