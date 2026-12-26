import { randomUUID } from 'node:crypto';
import { pinoHttp } from 'pino-http';

import { env } from './config/env.{{ext}}';

const pretty = env.NODE_ENV === 'development' && process.stdout.isTTY;

/** Install once before body parsing. Use req.log in handlers to keep the request ID. */
export const httpLogger = pinoHttp({
  level: env.NODE_ENV === 'test' ? 'silent' : env.LOG_LEVEL,
  ...(pretty && {
    customSuccessMessage: () => '',
    transport: {
      target: 'pino-pretty',
      options: {
        translateTime: 'SYS:HH:MM:ss.l',
        singleLine: true,
        ignore: 'pid,hostname,port,req,res,responseTime',
        messageFormat:
          '{if req.method}{req.method} {req.path} {end}' +
          '{if res.statusCode}{res.statusCode} {responseTime}ms {end}' +
          '{msg}{if req.id} · {req.id}{end}',
      },
    },
  }),
  genReqId(_req, res) {
    const id = randomUUID();
    res.setHeader('X-Request-Id', id);
    return id;
  },
  customLogLevel(_req, res, error) {
    if (error || res.statusCode >= 500) return 'error';
    if (res.statusCode >= 400) return 'warn';
    return 'info';
  },
  // Allowlist fields. Headers, cookies, query parameters and bodies may contain credentials.
  serializers: {
    req: ({ id, method, url }) => ({ id, method, path: url?.split('?')[0] }),
    res: ({ statusCode }) => ({ statusCode }),
    err: ({ type, code, stack }) => ({ type, code, location: stack?.split('\n    at ')[1] }),
  },
});

/** Use the HTTP logger's configuration for startup and shutdown events as well. */
export const logger = httpLogger.logger;
