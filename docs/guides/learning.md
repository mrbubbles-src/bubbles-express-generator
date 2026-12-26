# Learning Express

Choose the last concept that should already work. To teach middleware, start with `routing`. The router and controller already exist, and the title check is ready to move out of the controller.

From a checkout, run `npm ci` once in the repository root. Start a lesson in a new directory next to the generator.

```sh
node cli/index.js ../notes --learning --preset routing --pm npm
cd ../notes
npm run dev
```

Open [the server](http://127.0.0.1:3001/) to see `Hello Express!`. With the CLI installed, replace `node cli/index.js` with `bubbles-express`. Each command creates a new project. Your previous exercise stays in its own directory.

If port 3001 is busy, stop the other server with Ctrl+C or set `PORT` in your shell. For example, run `PORT=3002 npm run dev` in Bash or Zsh and use port 3002 in the requests below.

## Choose a starting point

| Preset | What works | What to try next |
| --- | --- | --- |
| `minimal` | One file with Express and `GET /` | Add a second response |
| `http` | List and create notes with JSON in the same file | Move the routes into a router |
| `routing` | Router and controller with an in-memory array | Extract the title check |
| `middleware` | Title validation, `next()` and a shared error handler | Restart the server and inspect the list |
| `database` | The same GET and POST routes persist notes | Fetch one note by ID |
| `crud` | GET, PATCH and DELETE by ID, including 400 and 404 responses | Limit how many notes the list returns |

Run `bubbles-express --learning` to choose interactively. The wizard asks for a destination and a stage. Only the last two stages need a database. `bubbles-express --learning -y` starts at `minimal` in `backend/`. For a fully specified command, give a directory and `--preset` and, where needed, a database.

JavaScript is the learning default. Add `--ts` for TypeScript with `npm run typecheck`. The default Node version follows your machine. Use `--node 24` to target a different supported version, `--pm bun` for Bun, or `--skip-install` to prepare files offline.

## Try the same request at each stage

From `http` onward, run this request in a second terminal.

```sh
curl -i http://127.0.0.1:3001/notes -H 'Content-Type: application/json' -d '{"title":"First idea"}'
```

Expect status 201 and a note with `id` and `title`. Open [the list](http://127.0.0.1:3001/notes). Repeat with an empty title to see status 400. In `http`, `routing` and `middleware`, restarting the server clears the array.

## Add persistence

Choose one connection to a disposable database. Use a separate directory for each project.

```sh
bubbles-express mongo-notes --learning --preset database --mongo
bubbles-express sql-notes --learning --preset crud --pg --ts
```

1. Copy `.env.example` to `.env` in the generated directory.
2. Set `MONGO_DB_URI` for MongoDB with Mongoose or `DATABASE_URL` for PostgreSQL with Drizzle.
3. For PostgreSQL only, run `npm run db:generate`, read the SQL in `drizzle/`, then run `npm run db:migrate`. The server never applies migrations automatically.
4. Run `npm run dev`, create a note, restart and fetch the list again. Use `bun run` instead of `npm run` for a Bun project.

At `crud`, replace `ID` in `/notes/ID` with the ID from the POST response. GET retrieves the note, PATCH accepts a new title and DELETE returns status 204. A malformed ID returns 400. A valid ID with no matching note returns 404.

These are local practice servers bound to `127.0.0.1`. Anyone reaching the API can change the notes. Use the [standard generator](../../README.md) for a project with production logging, tests and optional accounts or Docker.
