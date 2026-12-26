import express from 'express';
// {{#routed}}
import notesRouter from './routes/notes.{{ext}}';
// {{/routed}}
// {{#middleware}}
import { handleError } from './middleware/error-handler.{{ext}}';
// {{/middleware}}
// {{#db}}
import { connectDatabase } from './db/index.{{ext}}';
// {{/db}}

const app = express();
const port = Number(process.env.PORT) || 3001;
// {{#json}}

app.use(express.json());
// {{/json}}

app.get('/', (_req, res) => {
  res.send('Hello Express!');
});
// {{#http}}

const notes{{notesType}} = [];

app.get('/notes', (_req, res) => {
  res.json(notes);
});

app.post('/notes', (req, res) => {
  const title = req.body?.title;
  if (typeof title !== 'string' || !title.trim()) {
    res.status(400).json({ error: 'A title is required.' });
    return;
  }

  const note = { id: String(notes.length + 1), title: title.trim() };
  notes.push(note);
  res.status(201).json(note);
});
// {{/http}}
// {{#routed}}

app.use('/notes', notesRouter);
// {{/routed}}
// {{#middleware}}
app.use(handleError);
// {{/middleware}}
// {{#db}}

await connectDatabase();
// {{/db}}

app.listen(port, '127.0.0.1', (error) => {
  if (error) {
    console.error(`Cannot listen on port ${port}. Stop the other server or set PORT to a free port.`);
    process.exit(1);
  }
  console.log(`Listening on http://127.0.0.1:${port}`);
});
