import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';

import { env } from '../config/env.{{ext}}';
import * as schema from './schema.{{ext}}';

const client = postgres(env.DATABASE_URL, {
  max: 5,
  prepare: false,
  connect_timeout: 5,
  query_timeout: 10,
});

/** Reuse this schema-aware pool across all request handlers. */
export const db = drizzle(client, { schema });

/** Check connectivity at startup and for readiness probes, rejecting if the pool is unavailable. */
export async function pingDatabase() {
// {{#auth}}
  // Verify the users migration without loading any account data.
  await db.select().from(schema.usersTable).limit(0);
// {{/auth}}
// {{#no-auth}}
  await client`select 1`;
// {{/no-auth}}
}

export const connectDatabase = pingDatabase;

/** Release pooled connections once HTTP requests have drained. */
export async function closeDatabase() {
  await client.end({ timeout: 5 });
}
