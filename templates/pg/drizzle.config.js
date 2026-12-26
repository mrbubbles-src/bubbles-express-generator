import { existsSync } from 'node:fs';
import { defineConfig } from 'drizzle-kit';

if (existsSync('.env')) process.loadEnvFile();
const url = process.env.DATABASE_URL;
if (!url && !process.argv.includes('generate')) {
  throw new Error('Set DATABASE_URL in .env before connecting to PostgreSQL.');
}

export default defineConfig({
  out: './drizzle',
  schema: './src/db/schema.{{ext}}',
  dialect: 'postgresql',
  ...(url && { dbCredentials: { url } }),
});
