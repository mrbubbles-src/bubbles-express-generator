import { eq } from 'drizzle-orm';

import { db } from './index.js';
import { usersTable } from './schema.js';

/** Insert a validated account. A claimed username or email returns no row. */
export async function insertUser(values) {
  const [user] = await db
    .insert(usersTable)
    .values(values)
    .onConflictDoNothing()
    .returning({ id: usersTable.id, username: usersTable.username });
  return user;
}

/** Find the stored hash for a normalized email, or return undefined for an unknown account. */
export async function findUser(email) {
  const [user] = await db.select().from(usersTable).where(eq(usersTable.email, email)).limit(1);
  return user;
}
