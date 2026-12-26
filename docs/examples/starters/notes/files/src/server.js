import express from 'express';

const app = express();
const port = Number(process.env.PORT ?? 3000);
const notes = [{ id: 1, title: 'Read the template before running it' }];

app.get('/notes', (_request, response) => response.json(notes));
app.listen(port, '127.0.0.1', () => {
  console.log('Notes API listening on http://127.0.0.1:' + port + '/notes');
});
