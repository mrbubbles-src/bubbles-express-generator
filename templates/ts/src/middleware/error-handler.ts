import { STATUS_CODES } from 'node:http';
import type { ErrorRequestHandler } from 'express';
import { ZodError } from 'zod';

/** Mount last to map validation and HTTP errors to safe JSON, preserving Express stream handling. */
export const errorHandler: ErrorRequestHandler = (err, req, res, next) => {
  if (res.headersSent) return next(err);

  if (err instanceof ZodError) {
    const fields = err.issues.map(({ path, message }) => ({ field: path.join('.'), message }));
    res.status(422).json({ statusCode: 422, message: 'Invalid input', fields, requestId: req.id });
    return;
  }

  const status = err?.statusCode ?? err?.status;
  const statusCode = Number.isInteger(status) && status >= 400 && status < 600 ? status : 500;
  if (statusCode >= 500 && err instanceof Error) res.err = err;
  const message = STATUS_CODES[statusCode] ?? 'Request failed';
  res.status(statusCode).json({ statusCode, message, requestId: req.id });
};
