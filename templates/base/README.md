# {{name}}

## Run locally

{{#npm}}
This project uses Node.js {{node}} with npm.
{{/npm}}
{{#bun}}
This project uses Bun to run the server and Node.js {{node}} for development tools.
{{/bun}}
{{#localServer}}

If you use nvm, run `nvm install` in this directory to select the version in `.nvmrc`. Skip the package installation step if the generator already installed the dependencies.
{{/localServer}}
{{#existingDb}}

Set `{{dbKey}}` in `.env` to your database connection URL before running the commands below.
{{/existingDb}}
{{#dockerDb}}

Docker Compose runs only the database. Start Docker on your computer first. The Express server runs directly on your computer with `{{pm}} run dev` and connects through the local address in `.env`.
{{/dockerDb}}
{{#dockerServer}}

Start Docker and run the command below from this directory. Docker Compose installs the packages in the server image and starts two containers. Express waits for the database to be ready and connects to `db` on the private Compose network. Only the API is exposed on your computer.
{{/dockerServer}}
{{#dockerMigrate}}

The server container applies pending Drizzle migrations to the local PostgreSQL database before starting Express. The first migration creates the users table.
{{/dockerMigrate}}

```sh
{{#localServer}}
{{pm}} install
{{/localServer}}
{{#dbCommands}}
{{dbSteps}}
{{/dbCommands}}
{{#localServer}}
{{pm}} run dev
{{/localServer}}
```

Open [the API](http://localhost:3001/) or run `curl -i http://localhost:3001/health`. Liveness returns `{"status":"ok"}`. Use `GET /ready` to check readiness.
{{#dockerDb}}

Stop the local service with `docker compose down`. Its volume keeps the data. The local settings are for development only.
{{/dockerDb}}
{{#dockerServer}}

Save changes in `src/` to restart Express automatically. Follow the logs with `docker compose logs -f server` and check both containers with `docker compose ps`. Run the start command again after changing dependencies or configuration.

Stop both containers with `docker compose down`. The database volume keeps your data. This setup is for local development. Compose reads `.env` at runtime and supplies `{{dbKey}}` in `compose.yaml`. After cloning the project, copy `.env.example` to `.env` and fill in any required secrets.
{{/dockerServer}}

## Make your first change

Add a route in `src/app.{{ext}}` above the 404 handler. Express forwards rejected promises to `src/middleware/error-handler.{{ext}}`. Import `app` in tests to use Supertest without starting `src/server.{{ext}}`.

Use `req.log` inside a handler. Match the response's `X-Request-Id` to `req.id` in the logs. Keep credentials, cookies and request bodies out of new log fields.
{{#pg}}

Drizzle uses the shared pool in `src/db/index.{{ext}}`. Define tables in `src/db/schema.{{ext}}`, run `{{run}} db:generate`, review the SQL, then run `{{run}} db:migrate` against the intended database.
{{/pg}}
{{#mongo}}

Mongoose connects in `src/db/index.{{ext}}`. Add models under `src/db/` and reuse the default connection.
{{/mongo}}
{{#auth}}

## User accounts

Send JSON to `POST /users/register` with `username`, `email` and `password`. Use 3–30 letters or digits for the username and at least 8 characters, up to 72 UTF-8 bytes, for the password. Sign in with email and password at `POST /users/login`.

Both endpoints set an HTTP-only cookie. `GET /users/me` returns the signed identity. `POST /users/logout` clears the browser cookie. Tokens expire after seven days. Use server-side sessions if you need immediate revocation. The default login limit is in memory and applies per process.
{{/auth}}

## Configure and deploy

See `.env.example` and `src/config/env.{{ext}}`. Set `NODE_ENV=production` and `CORS_ORIGIN` to a comma-separated list of exact origins, such as `https://app.example.com`. Set `TRUST_PROXY=1` only behind one trusted proxy. Choose a port with `PORT` and control log volume with `LOG_LEVEL`.
{{#pg}}

Use a dedicated `DATABASE_URL` for each environment.
{{/pg}}
{{#mongo}}

Use a dedicated `MONGO_DB_URI` for each environment.
{{/mongo}}
{{#auth}}

The generator created a local `JWT_SECRET` in the ignored `.env`. For each deployment, generate a fresh secret with `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"` and store it in your secret manager. Production cookies require HTTPS.
{{/auth}}

Run `{{run}} lint` and `{{run}} test` before shipping. The tests in `tests/` use no external services.
{{#ts}}

Check the server and tests with `{{run}} typecheck`.
{{/ts}}
{{#nodeBuild}}

Compile with `npm run build` before running `npm start`. The output in `dist/` excludes tests.
{{/nodeBuild}}
{{#js}}

Start the server with `{{pm}} run start`.
{{/js}}
{{#bunTs}}

Start the TypeScript source directly with `bun run start`. Use `bun run build` if you need compiled JavaScript.
{{/bunTs}}
