import cors from 'cors';
import express from 'express';
import helmet from 'helmet';

import { env } from './config/env.{{ext}}';
// {{#db}}
import { pingDatabase } from './db/index.{{ext}}';
// {{/db}}
import { httpLogger } from './logger.{{ext}}';
import { errorHandler } from './middleware/error-handler.{{ext}}';
// {{#auth}}
import { users } from './routes/users.{{ext}}';
// {{/auth}}

/** Build an Express app for the HTTP server or Supertest without opening a socket. */
export function createApp() {
  const app = express();
  if (env.TRUST_PROXY === '1') app.set('trust proxy', 1);

  app.use(httpLogger);
  app.use(helmet());
  app.use(
    cors({
      origin: env.CORS_ORIGIN,
      exposedHeaders: ['X-Request-Id'],
// {{#auth}}
      credentials: true,
// {{/auth}}
    }),
  );
  app.use(express.json({ limit: '100kb' }));

  app.get('/', (_req, res) => {
    res.json({ name: '{{name}}', health: '/health', ready: '/ready' });
  });

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

// {{#no-db}}
  app.get('/ready', (_req, res) => {
    res.json({ status: 'ready' });
  });
// {{/no-db}}
// {{#db}}
  app.get('/ready', async (_req, res) => {
    try {
      await pingDatabase();
      res.json({ status: 'ready' });
    } catch (error) {
      if (error instanceof Error) res.err = error;
      res.status(503).json({ status: 'not_ready' });
    }
  });
// {{/db}}
// {{#auth}}

  app.use('/users', users);
// {{/auth}}

  app.use((req, res) => {
    res.status(404).json({ statusCode: 404, message: 'Route not found', requestId: req.id });
  });
  app.use(errorHandler);
  return app;
}

export const app = createApp();
