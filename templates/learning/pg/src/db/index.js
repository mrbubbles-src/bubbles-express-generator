import { existsSync } from 'node:fs';
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { notes } from './schema.{{ext}}';

if (existsSync('.env')) process.loadEnvFile();
const url = process.env.DATABASE_URL;
if (!url) throw new Error('Set DATABASE_URL in .env to connect to PostgreSQL.');

const client = postgres(url, { connect_timeout: 5 });
export const db = drizzle(client);

export async function connectDatabase() {
  // Check that the migration has created the table before accepting requests.
  try {
    await db.select().from(notes).limit(0);
  } catch {
    await client.end();
    throw new Error('Check DATABASE_URL and run the migration steps in README.md.');
  }
}
