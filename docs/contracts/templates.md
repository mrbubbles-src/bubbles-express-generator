# Standard servers

This page covers standard starters. See [learning mode](../guides/learning.md) for the smaller practice servers.

## Picking a starter

| Flags | What the project adds to the shared HTTP server |
| --- | --- |
| `--no-db` | No external services. This is the default with `-y`. |
| `--pg` | PostgreSQL, Drizzle, a schema entry point and migration commands |
| `--mongo` | Mongoose and a connection lifecycle |
| `--pg --auth` | PostgreSQL plus account routes and an initial users migration |
| `--mongo --auth` | MongoDB plus account routes and a user model with unique indexes |

Each choice works with JavaScript or TypeScript and npm or Bun. Only selected features contribute files and dependencies. By default, set `DATABASE_URL` or `MONGO_DB_URI` in `.env` to connect to your database.

## Local development with Docker

Choose **Database only** (`--docker`) to run a local database with `docker compose up -d --wait`. The generator fills in the development URL. Run Express on your computer. When running locally with PostgreSQL accounts, use `npm run db:migrate` or `bun run db:migrate` before starting Express.

Choose **Database and Express server** (`--docker-server`) to start both containers with `docker compose up --build -d --wait`. Compose waits for the database health check, then starts the server and checks its `/ready` endpoint. PostgreSQL projects with accounts apply pending migrations before Express starts. The database is reachable only inside the Compose network.

The server runs as the image's `node` user. Save files in `src/` to reload it. Run `docker compose logs -f server` to follow the logs. Run tests with `docker compose exec server npm run test` or `docker compose exec server bun run test`. PostgreSQL migrations generated inside the container appear in `drizzle/` on your computer.

Use `docker compose down` to stop the selected services. The named database volume persists across restarts. These settings are for local development.

## HTTP behavior

`src/app` exports `createApp()` and `app` for tests. Register new routes above the final 404 handler. `src/server` connects the selected database and opens the HTTP listener. On `SIGINT` or `SIGTERM` the server drains requests before disconnecting, with a ten-second shutdown deadline.

- `GET /` lists the project name and probe paths.
- `GET /health` returns 200 while the HTTP process is alive.
- `GET /ready` returns 200 when ready and 503 when the configured database cannot respond. PostgreSQL projects with accounts check the users schema at startup and on each probe without retrieving any records. Apply migrations before starting the server.

Helmet sets response headers. A CORS allowlist controls which browser origins can read responses. JSON input is limited to 100 KB. Zod validation failures become 422 responses. Other HTTP errors use standard status messages. Internal exceptions and stack traces stay out of responses.

## Logging

Use `req.log` in routes and `logger` for process events. Match the response's `X-Request-Id` to the request ID in Pino. The built-in HTTP records include method, path, status and elapsed time. They omit request and response headers, query strings and bodies. Avoid putting secrets in URL paths or custom log fields.

A development terminal gets compact Pino Pretty output. Production and redirected logs use JSON. The log level follows the HTTP status, with warnings for 4xx responses and errors for 5xx.

## User accounts

Select **Extras → User accounts** or pass `--auth` to include these endpoints. Without that selection, the generated project has no account model, authentication dependencies, user endpoints or JWT secret.

| Route | Behavior |
| --- | --- |
| `POST /users/register` | Accepts a username, email and password. Returns 201 with a session cookie or 409 for a duplicate account. |
| `POST /users/login` | Accepts email and password. Returns 200 with a session cookie, 401 for invalid credentials or 409 for an existing session. |
| `GET /users/me` | Returns the signed ID and username, or 401 without a valid cookie. |
| `POST /users/logout` | Clears the cookie and returns 204. |

Registration and login share a per-process limit of 10 requests per IP every 15 minutes. Usernames contain 3–30 ASCII letters or digits. Passwords are preserved exactly and must have at least eight characters with at most 72 UTF-8 bytes for bcrypt. Email addresses are trimmed and lowercased. The database enforces uniqueness during concurrent registrations.

The signed token lasts seven days. The browser cookie uses `HttpOnly`, `SameSite=Lax` and, in production, `Secure`. Logout removes the local cookie. A previously copied token can remain valid until expiry. If your application needs immediate revocation, shared rate limits or cross-site cookies, design the session store, proxy policy and CSRF protection for that deployment.

## Development and builds

Node and Bun watch the source directly. TypeScript 7 uses strict NodeNext modules, ES2024, erasable syntax, explicit `.ts` imports and rewritten JavaScript extensions on emit. `typecheck` covers source, tests and tool configuration. `build` emits only server code into `dist/`. For Node, run `npm run build` before `npm start` in TypeScript projects. Bun starts the source directly.
