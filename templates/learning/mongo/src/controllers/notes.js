// {{#ts}}
import type { RequestHandler } from 'express';
// {{/ts}}
import { Note } from '../models/note.{{ext}}';

export const listNotes{{handler}} = async (_req, res) => {
  const notes = await Note.find();
  res.json(notes);
};

export const createNote{{handler}} = async (req, res) => {
  const note = await Note.create({ title: req.body.title.trim() });
  res.status(201).json(note);
};
// {{#crud}}

export const getNote{{idHandler}} = async (req, res) => {
  const note = await Note.findById(req.params.id);
  if (!note) {
    res.status(404).json({ error: 'Note not found.' });
    return;
  }
  res.json(note);
};

export const updateNote{{idHandler}} = async (req, res) => {
  const note = await Note.findByIdAndUpdate(
    req.params.id,
    { title: req.body.title.trim() },
    { returnDocument: 'after', runValidators: true },
  );
  if (!note) {
    res.status(404).json({ error: 'Note not found.' });
    return;
  }
  res.json(note);
};

export const deleteNote{{idHandler}} = async (req, res) => {
  const note = await Note.findByIdAndDelete(req.params.id);
  if (!note) {
    res.status(404).json({ error: 'Note not found.' });
    return;
  }
  res.sendStatus(204);
};
// {{/crud}}
