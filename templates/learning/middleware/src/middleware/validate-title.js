// {{#ts}}
import type { RequestHandler } from 'express';

// {{/ts}}
export const validateTitle{{handler}} = (req, _res, next) => {
  const title = req.body?.title;
  if (typeof title !== 'string' || !title.trim()) {
    next({ status: 400, message: 'A title is required.' });
    return;
  }
  next();
};
