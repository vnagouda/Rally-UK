import { pgTable, uuid, varchar, timestamp, date } from "drizzle-orm/pg-core";
import { citext } from "../custom-types.js";

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  phoneE164: citext("phone_e164"),
  phoneHash: varchar("phone_hash", { length: 64 }),
  firstName: varchar("first_name", { length: 50 }).notNull(),
  lastName: varchar("last_name", { length: 50 }).notNull(),
  email: citext("email"),
  authProvider: varchar("auth_provider", { length: 20 }).notNull().default("phone"),
  dateOfBirth: date("date_of_birth").notNull(),
  status: varchar("status", { length: 32 }).notNull().default("active"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

// Composite UNIQUE (provider, provider_subject) enforced in 0011_auth_identities.sql (ADR-0005, ADR-0015)
export const userIdentities = pgTable("user_identities", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  provider: varchar("provider", { length: 20 }).notNull(),
  providerSubject: varchar("provider_subject", { length: 255 }).notNull(),
  email: citext("email"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  lastSignInAt: timestamp("last_sign_in_at", { withTimezone: true }).notNull().defaultNow(),
});
