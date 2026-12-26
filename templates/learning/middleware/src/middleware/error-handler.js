// {{#ts}}
import type { ErrorRequestHandler } from 'express';

// {{/ts}}
// Express recognizes error handlers by their four parameters.
export const handleError{{errorHandler}} = (error, _req, res, _next) => {
  if (error.type === 'entity.parse.failed') {
    res.status(400).json({ error: 'Invalid JSON.' });
  } else if (error.status === 400) {
    res.status(400).json({ error: error.message });
  } else if (error.status === 413) {
    res.status(413).json({ error: 'Request too large.' });
  } else {
    res.status(500).json({ error: 'Something went wrong.' });
  }
};
