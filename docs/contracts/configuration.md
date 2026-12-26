# Configuration

## Generator

Use `--pm npm` or `--pm=bun` for one run or export `BUBBLES_PM` to choose a default. Use `--skip-install` or `BUBBLES_SKIP_INSTALL=1` to write files only. See [CLI behavior](cli-behavior.md) for accepted combinations.

## Custom templates

Custom templates bypass `BUBBLES_PM` and `BUBBLES_SKIP_INSTALL`. The only optional credential for template retrieval is `BUBBLES_GITHUB_TOKEN`. Public sources need no token. For private access, use a fine-grained token with read-only **Contents** permission limited to the required repository. Inject it through a secret manager for one command. The GitHub adapter sends it only to `https://api.github.com` and refuses redirects. It never uses `GH_TOKEN`, `GITHUB_TOKEN` or a Git CLI login.

`registry add` stores one JSON file per alias in `~/.config/bubbles-express-generator/registries/` under the user's home directory. Each file contains only `source`, an absolute local path or a GitHub reference pinned to a full commit ID. Saved paths and private repository names may be sensitive. Keep this directory private. The CLI never saves the token, imports settings from downloaded files or automatically updates aliases. Use [the registry commands](../guides/custom-templates.md#save-a-shortcut-on-this-computer) to manage them.

## Learning projects

The server listens on `127.0.0.1` at port 3001. Set `PORT` in the shell to change it. For the last two stages, copy `.env.example` to `.env` and set `MONGO_DB_URI` or `DATABASE_URL` to a practice database. Follow the [learning guide](../guides/learning.md) for PostgreSQL migrations.

## Standard projects

The HTTP-only starter runs with defaults. Copy `.env.example` to `.env` when you need overrides. Database starters already have a local `.env`. Settings supplied by the process take precedence. The app validates configuration once at startup and reports failing keys without printing their values.

| Setting | Default and behavior |
| --- | --- |
| `NODE_ENV` | `development`, `test` or `production`. Defaults to `development`. |
| `PORT` | Integer from 1 through 65535. Defaults to `3001`. |
| `LOG_LEVEL` | `fatal`, `error`, `warn`, `info` (default), `debug`, `trace` or `silent`. Tests use silent logs. |
| `CORS_ORIGIN` | Comma-separated HTTP(S) origins without credentials, paths or query strings. The development default is `http://localhost:3000`. Set explicitly in production. |
| `TRUST_PROXY` | `0` by default. Set to `1` only with exactly one trusted reverse proxy between clients and Express. |
| `DATABASE_URL` | Required to connect to PostgreSQL, migrate or run Drizzle Studio. Schema generation works offline. |
| `MONGO_DB_URI` | Required for MongoDB. Accepts `mongodb://` and `mongodb+srv://` URIs. |
| `JWT_SECRET` | Required for accounts. At least 32 characters. The generator creates 32 random bytes encoded as hex in the ignored local `.env`. |

For a fresh deployment or a new checkout of an account project, create a separate secret with `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`. Keep it out of source control and logs. Changing the secret signs everyone out.

Without Docker, set the connection URL in `.env`. With **Database only**, Compose binds PostgreSQL to `127.0.0.1:5432` or MongoDB to `127.0.0.1:27017`. If that port is in use, change both the host-side mapping and the URL in `.env`.

With **Database and Express server**, the database stays on the Compose network. Compose supplies the URL using the hostname `db` and reads the remaining settings from `.env` at runtime. Only the API binds to `127.0.0.1` on `PORT` (default 3001). Rerun `docker compose up --build -d --wait` after changing configuration. Use your own database credentials and HTTPS in production.
