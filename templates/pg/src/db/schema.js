// {{#auth}}
import { pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';

/** Persist login credentials with database-enforced uniqueness, including concurrent signups. */
export const usersTable = pgTable('users', {
  id: uuid().defaultRandom().primaryKey(),
  username: text().notNull().unique(),
  email: text().notNull().unique(),
  passwordHash: text().notNull(),
  createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
});
// {{/auth}}
// {{#no-auth}}
// Export Drizzle tables here, then run db:generate and db:migrate.
export {};
// {{/no-auth}}
