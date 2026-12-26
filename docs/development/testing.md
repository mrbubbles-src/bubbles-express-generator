# Testing

## Fast checks

Install the root lockfile with `npm ci`, then run `npm run lint` and `npm test`. With Bun installed, `bun run test:bun` invokes the same Vitest suites.

- `tests/cli.test.js` runs the real CLI in isolated temporary directories. It checks all 52 combinations of language, database, accounts, Docker and package manager, plus secrets, optional files, paths, flags and installer failures.
- `tests/ui.test.js` drives wizard choices and directory conflicts through mocked terminal prompts. It checks that all extras start unchecked, only the Docker selection triggers the service question, the database alone is preselected and cancellation and overwrite confirmation preserve existing work.
- `tests/menu.test.js` sends keystrokes to real Clack prompts over isolated streams. It covers the Shellby shortcut, cursor movement, cancellation, visibility across questions and the compact and plain text fallbacks.
- `tests/learning.test.js` checks the exact file list, dependency set and stage boundaries across 32 learning variants. Four stages use no database and two stages support two databases each. Both languages and both package managers are covered.
- `tests/custom.test.js` checks the documented example, metadata, size and path limits, destination protection, local aliases and binary copying. Marker scripts and fake installers detect accidental execution with `--check`, ordinary copies and `-y`.
- `tests/github.test.js` uses local Git data API fixtures for pinned checks, cancellation, private access, redirects, rate limits, incomplete responses and parity with local files. It never reaches a real repository or requires credentials.

## Packed starter checks

Run `npm run test:starters -- npm` and `npm run test:starters -- bun` from the repository root. Both commands need npm registry access. The Bun check also needs Bun in PATH.

Each run also checks and copies the [Notes template](../examples/starters/notes) using the packed CLI. It verifies the output bytes and confirms that dependencies, template metadata and built-in runtime settings were omitted. The example itself is never executed by the generator.

`tests/check-starters.js` creates a local npm tarball, installs it in a temporary directory and builds ten projects per package manager. Each runs lint and tests. TypeScript projects also run type checking and compilation. PostgreSQL projects generate migrations offline and verify that applying them without a connection URL fails with a setup hint. Sixteen additional projects per package manager check the database-only and two-container files and URLs without installing dependencies or starting containers.

The HTTP-only checks exercise production startup, native TypeScript and Bun's file watcher. Real HTTP requests verify health, request IDs, body limits and log filtering before signal-based shutdown. Temporary files are removed on exit.

GitHub Actions runs the fast checks and the packed npm projects on Node 22.18, 24 and 26. The Bun job uses Node 26 for tooling. Both package managers check the generated `.nvmrc` against the real Node version and verify the installed Node types for TypeScript.

The required GitHub check named `test` waits for both matrices. It passes only if all generator and starter jobs succeed, including the database checks described below.

## Packed learning checks

Run `npm run test:learning -- npm` or `npm run test:learning -- bun` to install all 16 learning variants for that package manager. The checks run real HTTP requests for the first four stages, type-check TypeScript, verify missing configuration errors and generate PostgreSQL migrations.

Add `--databases` for persistence and CRUD verification, for example `npm run test:learning -- npm --databases`. This requires Docker Compose. The test starts one isolated MongoDB and one PostgreSQL service, uses a fresh database for each project and removes the containers and volumes afterwards. It ignores local `MONGO_DB_URI` and `DATABASE_URL` values. It verifies data across restarts, invalid inputs, missing records, updates and deletions. The CI jobs exercise persistence with npm on Node 24 and with Bun.

## Local database check

Create a project with `--pg` or `--mongo` in a fresh directory. Check that `compose.yaml` is absent and set the connection URL in `.env` to a disposable database. Start the server without a migration. Verify steps 1 and 2 below, then stop the server.

Repeat with `--pg --docker` or `--mongo --docker` in a new directory. Follow the generated README to start the local database and run Express on the host. To test user accounts, add `--auth` to either setup and apply the initial migration for PostgreSQL.

1. Request `/health` and `/ready`. Both should return 200.
2. By default, `POST /users/register` should return 404. With `--auth`, register a user, keep the cookie, then call `/users/me` and `/users/logout`. Sign in again with `/users/login`.
3. Run `docker compose stop`. Check that `/health` still returns 200 and `/ready` returns 503.
4. Run `docker compose up -d --wait` and check for readiness after reconnection.
5. Interrupt the app with Ctrl+C and run `docker compose down` to stop the service.

## Database and server in Docker

1. Generate a fresh project with `--pg --docker-server` or `--mongo --docker-server`. Verify that the CLI skips the local install. Run `docker compose config -q` and `docker compose up --build -d --wait` in the project.
2. Check `docker compose ps` for two healthy services and a loopback port only on the server. Repeat steps 1 and 2 of the local database check. Save a change in `src/app` and verify the response updates without rebuilding.
3. For PostgreSQL without accounts, define a table, run `docker compose exec server npm run db:generate` and inspect the SQL under `drizzle/`. Apply it with `docker compose exec server npm run db:migrate`. Substitute `bun` in Bun projects.
4. With PostgreSQL and `--auth`, verify the initial migration ran automatically. Restart the server with `docker compose restart server` and confirm the same user can still sign in.
5. Run `docker compose down` to stop both containers.
