import { model, Schema } from 'mongoose';

const noteSchema = new Schema({
  title: { type: String, required: true },
});

// Keep the same public fields as the in-memory API.
noteSchema.set('toJSON', {
  transform(_document, note) {
    return { id: String(note._id), title: note.title };
  },
});

export const Note = model('Note', noteSchema);
