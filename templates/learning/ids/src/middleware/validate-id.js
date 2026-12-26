// {{#ts}}
import type { RequestHandler } from 'express';
// {{/ts}}
// {{#mongo}}
import { isObjectIdOrHexString } from 'mongoose';
// {{/mongo}}

export const validateId{{idHandler}} = (req, _res, next) => {
  const { id } = req.params;
// {{#mongo}}
  if (!isObjectIdOrHexString(id)) {
// {{/mongo}}
// {{#pg}}
  // PostgreSQL serial IDs are positive 32-bit integers.
  if (!/^[1-9]\d*$/.test(id) || Number(id) > 2147483647) {
// {{/pg}}
    next({ status: 400, message: 'Invalid note ID.' });
    return;
  }
  next();
};
