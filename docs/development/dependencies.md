# Dependency choices

## CLI

`@clack/prompts` provides prompts, formatting and progress. The built-in choice menus use its underlying `@clack/core` prompts directly so Shellby can react to `?` and redraw with the current selection. Node's standard library handles flags, file operations, terminal colors and installers. There is no update check on startup. Use `npx bubbles-express-generator@latest` for the published version.

The generator uses ESLint 10 with `@eslint/js` and `globals`, and Vitest 5 for tests. Update the root manifest and lockfile together.

## Optional macOS file watcher

Vite (via Vitest) and tsx (via Drizzle Kit) can pull in `fsevents` on macOS. npm metadata flags an install script for `fsevents@2.3.3`, but the published archive already contains a universal `fsevents.node` binary and no install hook. The generator and affected npm starters record `"allowScripts": { "fsevents": false }`. This keeps the watcher available without granting permission to run install scripts. npm 11 reports script reviews, while npm 12 enforces the policy by default. Review other packages separately and recheck the binary when upgrading `fsevents`.

## Learning projects

The first four stages use Express alone at runtime. TypeScript adds the compiler and matching declarations for Node and Express. Database and CRUD projects add either Mongoose or Drizzle ORM with Postgres.js and Drizzle Kit. The generator reads these versions from the same package fragments as the standard starters.

## Standard projects

| Layer | Direct dependencies |
| --- | --- |
| Base server | Express 5, Helmet, CORS, Pino HTTP and Zod |
| Base development | Oxlint, Pino Pretty, Prettier, Supertest and Vitest |
| TypeScript | TypeScript 7 and applicable Node, Express and library declarations |
| MongoDB | Mongoose |
| PostgreSQL | Drizzle ORM and Postgres.js, plus Drizzle Kit for development |
| Accounts | bcrypt, cookie-parser, express-rate-limit and jsonwebtoken |

Node provides watch mode, native TypeScript execution and environment-file loading. The TypeScript compiler checks unused declarations, strict nullability, optional properties and indexed access. Oxlint handles both languages without the TypeScript compiler API dependency of `typescript-eslint` 8, whose stable peer range excludes TypeScript 7.

Drizzle Kit 0.31.11 still pulls older esbuild-kit loaders. The PostgreSQL manifest updates only esbuild ranges below 0.25 to 0.28.2 or a compatible patch. Recheck the override when upgrading Drizzle Kit.

## Optional Docker images

Compose uses `postgres:18-alpine` or `mongo:8.0` for local data. The optional development server uses `node:<selected version>-bookworm-slim`. Bun projects also copy Bun from `oven/bun:1.5.0-slim`. Check the image tag exists when pinning an exact Node release. No Docker client library is bundled with the generator.

## Updating

Check npm's stable tags and peer ranges before changing package fragments. Keep the supported Node lines, their `@types/node` versions in `cli/node-version.js`, the root engines and the CI matrix in sync. Render projects using the generator to run `npm outdated` and `npm audit` against their resolved trees. Run the [packed starter checks](testing.md) with both package managers and verify migrations against disposable data after database upgrades.
