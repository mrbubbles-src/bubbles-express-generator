// {{#ts}}
import type { RequestHandler } from 'express';

// {{/ts}}
const notes{{notesType}} = [];

export const listNotes{{handler}} = (_req, res) => {
  res.json(notes);
};

export const createNote{{handler}} = (req, res) => {
  const title = req.body?.title;
// {{#routing}}
  if (typeof title !== 'string' || !title.trim()) {
    res.status(400).json({ error: 'A title is required.' });
    return;
  }
// {{/routing}}

  const note = { id: String(notes.length + 1), title: title.trim() };
  notes.push(note);
  res.status(201).json(note);
};
