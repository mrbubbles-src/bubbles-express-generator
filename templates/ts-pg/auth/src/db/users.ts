import { eq } from 'drizzle-orm';

import { db } from './index.ts';
import { usersTable } from './schema.ts';

/** Insert a validated account. A claimed username or email returns no row. */
export async function insertUser(values: typeof usersTable.$inferInsert) {
  const [user] = await db
    .insert(usersTable)
    .values(values)
    .onConflictDoNothing()
    .returning({ id: usersTable.id, username: usersTable.username });
  return user;
}

/** Find the stored hash for a normalized email, or return undefined for an unknown account. */
export async function findUser(email: string) {
  const [user] = await db.select().from(usersTable).where(eq(usersTable.email, email)).limit(1);
  return user;
}
