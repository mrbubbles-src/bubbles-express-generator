// {{#ts}}
import type { RequestHandler } from 'express';
// {{/ts}}
// {{#crud}}
import { eq } from 'drizzle-orm';
// {{/crud}}
import { db } from '../db/index.{{ext}}';
import { notes } from '../db/schema.{{ext}}';

// Return the same string ID as the in-memory API.
function publicNote(row{{rowType}}) {
  return { id: String(row.id), title: row.title };
}

export const listNotes{{handler}} = async (_req, res) => {
  const rows = await db.select().from(notes).orderBy(notes.id);
  res.json(rows.map(publicNote));
};

export const createNote{{handler}} = async (req, res) => {
  const [note] = await db.insert(notes).values({ title: req.body.title.trim() }).returning();
  res.status(201).json(publicNote(note));
};
// {{#crud}}

export const getNote{{idHandler}} = async (req, res) => {
  const [note] = await db.select().from(notes).where(eq(notes.id, Number(req.params.id)));
  if (!note) {
    res.status(404).json({ error: 'Note not found.' });
    return;
  }
  res.json(publicNote(note));
};

export const updateNote{{idHandler}} = async (req, res) => {
  const [note] = await db.update(notes)
    .set({ title: req.body.title.trim() })
    .where(eq(notes.id, Number(req.params.id)))
    .returning();
  if (!note) {
    res.status(404).json({ error: 'Note not found.' });
    return;
  }
  res.json(publicNote(note));
};

export const deleteNote{{idHandler}} = async (req, res) => {
  const [note] = await db.delete(notes).where(eq(notes.id, Number(req.params.id))).returning();
  if (!note) {
    res.status(404).json({ error: 'Note not found.' });
    return;
  }
  res.sendStatus(204);
};
// {{/crud}}
