import { once } from 'node:events';
import { promisify } from 'node:util';

import { app } from './app.{{ext}}';
import { env } from './config/env.{{ext}}';
// {{#db}}
import { closeDatabase, connectDatabase } from './db/index.{{ext}}';
// {{/db}}
import { logger } from './logger.{{ext}}';

try {
// {{#db}}
  await connectDatabase();
// {{/db}}
  const server = app.listen(env.PORT);
  await once(server, 'listening');
  logger.info({ port: env.PORT }, `Listening on http://localhost:${env.PORT}`);

  let stopping = false;

  /** Drain in-flight requests once on SIGINT or SIGTERM, with a deadline for stuck clients. */
  async function shutdown() {
    if (stopping) return;
    stopping = true;
    logger.info('Shutting down');
    const deadline = setTimeout(() => {
      logger.error('Shutdown timed out');
      process.exit(1);
    }, 10_000).unref();

    try {
      await promisify(server.close).call(server);
// {{#db}}
      await closeDatabase();
// {{/db}}
      clearTimeout(deadline);
      logger.info('Server stopped');
    } catch (err) {
      logger.error({ err }, 'Shutdown failed');
      process.exitCode = 1;
    }
// {{#bun}}
    // Bun keeps its file watcher alive even after the last socket closes.
    if (process.execArgv.includes('--watch')) process.exit();
// {{/bun}}
  }

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
} catch (err) {
// {{#no-db}}
  logger.fatal({ err }, `Could not listen on port ${env.PORT}`);
// {{/no-db}}
// {{#db}}
  logger.fatal(
    { err },
    'Check PORT and {{dbKey}}. Make sure the database is running and accepting connections.{{dbHint}}',
  );
// {{/db}}
  process.exitCode = 1;
// {{#db}}
  await closeDatabase();
// {{/db}}
}
