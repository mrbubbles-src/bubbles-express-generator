import { existsSync } from 'node:fs';
import { z } from 'zod';

if (process.env.NODE_ENV !== 'test' && existsSync('.env')) process.loadEnvFile();

const origin = z
  .url({ protocol: /^https?$/ })
  .transform((value) => new URL(value))
  .refine(
    (url) => url.pathname === '/' && !url.search && !url.hash && !url.username && !url.password,
  )
  .transform((url) => url.origin);

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3001),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  TRUST_PROXY: z.enum(['0', '1']).default('0'),
  CORS_ORIGIN: z
    .string()
    .default(process.env.NODE_ENV === 'production' ? '' : 'http://localhost:3000')
    .transform((value) => value.split(',').map((item) => item.trim()))
    .pipe(z.array(origin).min(1)),
// {{#mongo}}
  MONGO_DB_URI: z.string().regex(/^mongodb(\+srv)?:\/\/.+/),
// {{/mongo}}
// {{#pg}}
  DATABASE_URL: z.string().regex(/^postgres(ql)?:\/\/.+/),
// {{/pg}}
// {{#auth}}
  JWT_SECRET: z.string().trim().min(32),
// {{/auth}}
});

const result = schema.safeParse(process.env);
if (!result.success) {
  const keys = result.error.issues.map((issue) => issue.path.join('.'));
  throw new Error(`Invalid or missing environment settings: ${keys.join(', ')}. See .env.example.`);
}

/** Import these checked settings in handlers instead of parsing process.env on each request. */
export const env = result.data;
