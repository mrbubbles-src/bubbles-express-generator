# bubbles-express-generator [![npm version](https://badge.fury.io/js/bubbles-express-generator.svg)](https://www.npmjs.com/package/bubbles-express-generator)

Start an Express 5 API with JavaScript or TypeScript, npm or Bun. The default TypeScript project runs without a database, credentials or Docker. Add PostgreSQL or MongoDB for persistence. User accounts and Docker Compose are independent extras, both off by default.

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="assets/images/bubbles-express.png">
  <img src="assets/images/bubbles-express.gif" alt="In the wizard, pressing ? shows Shellby’s tips for running PostgreSQL alone or with Express in Docker. The demo creates orbit-api with TypeScript, npm and Node.js 24 and shows the command to start both containers.">
</picture>

[Download the setup demo (MP4, 22 seconds)](assets/videos/bubbles-express.mp4?raw=true) · [View the final commands (PNG)](assets/images/bubbles-express.png)

For teaching or practice, [learning mode](docs/guides/learning.md) starts at one of six stages, from a single GET route to a small CRUD API. To share your own project, use a [custom template](docs/guides/custom-templates.md). See the [documentation index](docs/README.md) for all guides.

## Installation

Use Node.js 22.18 or later in the 22.x line, 24.x or 26.x. Bun users also need Node for the development tools.

The examples below use version 2. Start the interactive wizard with `npx bubbles-express-generator@2` or `bunx --bun bubbles-express-generator@2`. A global install with `npm install -g bubbles-express-generator@2` also provides the short command `bubbles-express`.

To try the generator from a checkout, run these commands from the repository root.

```sh
npm ci
node cli/index.js ../my-api -y
cd ../my-api
npm run dev
```

Open [localhost:3001/health](http://localhost:3001/health) to check that the server responds. Add your first route in `src/app.ts`.

## Learning mode

Choose what should already work before the lesson starts. To teach middleware, start with `routing` and extract the title check during the lesson.

```sh
# Run from this checkout after npm ci
node cli/index.js --learning
node cli/index.js ../demo --learning -y
node cli/index.js ../notes --learning --preset routing
node cli/index.js ../sql-notes --learning --preset crud --pg --ts
```

The stages are `minimal`, `http`, `routing`, `middleware`, `database` and `crud`. The last two use MongoDB with Mongoose or PostgreSQL with Drizzle. Learning defaults to JavaScript and the current runtime's package manager. Projects listen on [127.0.0.1:3001](http://127.0.0.1:3001/) and include a short exercise. Follow the [learning guide](docs/guides/learning.md) for requests and database setup.

## Custom templates

Use `--template` to copy a project from a local directory, a GitHub repository or an optional user-managed registry. Anyone can share a template directly. There is no central submission process. Standard projects and learning lessons never contact a template registry.

> [!WARNING]
> **There is currently no official registry.** The generator maintainers do not vet or continuously monitor third-party sources. Automated checks cannot rule out harmful code. Use custom templates at your own risk. Review the exact files, scripts, lockfiles and dependencies before trusting the workspace, installing or running it.

```sh
# Run from this checkout after npm ci
node cli/index.js --template ./docs/examples/starters/notes --check
node cli/index.js ../my-notes --template ./docs/examples/starters/notes
```

Custom mode never installs dependencies or runs template scripts, even with `-y`. Checking a registry alone validates only the index. Use `--item notes --check` to inspect its Notes template. The [sharing guide](docs/guides/custom-templates.md) covers GitHub links, private repositories, local aliases and what to review. The [format reference](docs/contracts/custom-templates.md) describes the files and validation limits.

## Standard usage examples

```sh
# Interactive setup
npx bubbles-express-generator

# TypeScript, no database, npm
npx bubbles-express-generator my-api -y

# Target the Node.js version used by your deployment
npx bubbles-express-generator my-api -y --node 24

# JavaScript, PostgreSQL and Drizzle
npx bubbles-express-generator my-api --js --pg --pm npm

# PostgreSQL in Docker, Express on your computer
npx bubbles-express-generator my-api -y --pg --docker

# MongoDB and Express in separate containers
npx bubbles-express-generator my-api -y --mongo --docker-server

# TypeScript, MongoDB and user accounts, install later
bunx --bun bubbles-express-generator my-api --ts --mongo --auth --pm bun --skip-install
```

The wizard asks only for missing choices. Use the arrow keys to navigate, Space to toggle extras and Enter to confirm. A complete command skips the wizard. `-y` fills in missing choices and never authorizes an overwrite.

Press `?` in a standard or learning menu to ask **Shellby** about the highlighted choice. Move the cursor to see another tip, or press `?` again to hide the tips. Use the key combination that types a question mark on your keyboard, such as Shift + / on US QWERTY or Shift + ß on German QWERTZ.

| Option | Effect |
| --- | --- |
| `[directory]` | Use a path or `.` for the current directory. The default is `backend`. |
| `-y`, `--yes` | Accept defaults for omitted choices. |
| `--ts`, `--js` | TypeScript 7 by default, or JavaScript. |
| `--no-db` | Start with HTTP only, the default. |
| `--pg`, `--mongo` | Add PostgreSQL with Drizzle or MongoDB with Mongoose. |
| `--auth` | Add user accounts to a database project. Off by default. |
| `--no-auth` | Explicitly omit user accounts and skip the option in the wizard. |
| `--docker` | Run just PostgreSQL or MongoDB in Docker. Off by default. |
| `--docker-server` | Run the selected database and Express in separate containers. |
| `--pm npm`, `--pm bun` | Select a package manager. With `-y`, the runtime determines the default. |
| `--node <version>` | Use `current` (default), `22`, `24`, `26` or an exact release such as `22.18.0`. |
| `--agents` | Create `AGENTS.md` with only the heading `# Project instructions`. The deprecated `--claude` alias selects the same file. |
| `--skip-install` | Skip installing packages on your computer. |
| `-h`, `--help`, `-v`, `--version` | Display help or the installed version. |

## Choosing Node.js

The generator stores the active Node.js version in `.nvmrc` by default. To target a different release, select **Change Node.js** under **Extras** or pass `--node`. The generated `engines.node` range and TypeScript declarations follow the selected major.

If you target a different version for a local npm project, switch versions in the project directory before running `npm install` and `npm run dev`. With nvm, `nvm install` reads `.nvmrc` and activates the requested version. With `--docker-server`, the server image uses the chosen version and installs packages during the build. See [Node.js selection](docs/contracts/cli-behavior.md#nodejs-selection) for exact versions and Bun.

## What's included

- A testable Express app, an HTTP entry point, Helmet, a CORS allowlist, limited JSON bodies and validated environment settings.
- Liveness at `GET /health` and readiness at `GET /ready`. Database projects check a live connection for readiness.
- Pino request logs, a server-generated `X-Request-Id`, JSON errors and a bounded shutdown on `SIGINT` or `SIGTERM`.
- A project-specific README, Vitest and Supertest tests, Oxlint and Prettier. TypeScript projects include strict type checking and a separate production build.

Select **Extras → User accounts** or pass `--auth` for registration, login, signed HTTP-only session cookies, a session endpoint and logout. Review [the authentication defaults](docs/contracts/templates.md#user-accounts) before deploying.

## Running a database project

By default, set `DATABASE_URL` for PostgreSQL or `MONGO_DB_URI` for MongoDB in the generated `.env`. Leave **Docker Compose** unchecked to use an existing database.

Select **Extras → Docker Compose** to choose what runs in Docker. The generator prepares the files and prints the commands. You decide when to start Docker.

| Choice | How to start |
| --- | --- |
| **Database only** (preselected, `--docker`) | Run `docker compose up -d --wait`. Express runs on your computer and connects through `127.0.0.1`. |
| **Database and Express server** (`--docker-server`) | Run `docker compose up --build -d --wait` to start both containers. Only the API is exposed on your computer. |

When running Express locally, use `npm run dev` or `bun run dev`. For PostgreSQL with accounts, run `npm run db:migrate` or `bun run db:migrate` first. The server container handles this migration automatically.

Both server setups reload changes in `src/`. With the server in Docker, use `docker compose logs -f server` to follow its output. Run `docker compose down` to stop the containers and keep the database volume.

## Architecture and folder structure

| Location | Responsibility |
| --- | --- |
| `cli/` | Parse flags, prompt for choices, render files and run the installer. |
| `cli/custom/` | Explicit local and GitHub sources, validation, registry aliases and copying. |
| `templates/base/` | Shared Express runtime, tests, configuration and project README. |
| `templates/js/`, `templates/ts/` | Language-specific scripts, types and handlers. |
| `templates/pg/`, `templates/mongo/` | Database clients and migrations where needed. |
| `templates/docker/`, `templates/docker-server/` | Optional Compose services and development server image. |
| `templates/{js,ts}-{pg,mongo}/` | Account persistence for the selected language and database. |
| `templates/learning/` | Lesson entry points, controllers, middleware and exercises. |
| `templates/agent-instructions/` | Optional heading for project instructions. |
| `.agents/skills/` | Writing guides for contributors. These stay in the repository. |
| `tests/` | CLI, wizard and packed starter tests. |

Standard apps keep the HTTP stack in `src/app`, process lifecycle in `src/server` and validated settings in `src/config/env`. Files use the selected language's extension. See [the structure guide](docs/architecture/generator.md) for how the generator combines these files.

## Configuration and environment variables

The CLI reads `BUBBLES_PM=npm|bun` and `BUBBLES_SKIP_INSTALL=1`. Explicit flags take precedence. Without a terminal, pass a directory, language, database and package manager for standard projects or use `--yes`. A learning project needs a directory and preset or `--yes`. Always name the database for unattended persistent lessons.

In a standard project, see `.env.example` for `PORT`, `NODE_ENV`, `LOG_LEVEL`, `CORS_ORIGIN`, `TRUST_PROXY` and any database or session settings. Production requires explicit origins. Keep local secrets out of Git and generate independent deployment secrets. See [configuration](docs/contracts/configuration.md).

## Testing

```sh
npm run lint
npm test
npm run test:starters -- npm
npm run test:starters -- bun
npm run test:learning -- npm
npm run test:learning -- bun
```

The fast tests exercise 52 standard combinations, 32 learning combinations, custom templates and simulated GitHub responses without downloading project dependencies. The packed checks install projects from a local tarball and need npm registry access. Append `--databases` to a learning check to test persistence with disposable Docker services. See [testing](docs/development/testing.md) for details.

## Contributing

Run the fast checks above and the relevant starter checks for your change. Add regression tests, update the [project documentation](docs/README.md) and record user-facing changes in [CHANGELOG.md](CHANGELOG.md). See the [contribution guide](docs/development/contributing.md).

## License and credits

[MIT](LICENSE) © Manuel Fahrenholz ([@mrbubbles-src](https://github.com/mrbubbles-src)).
