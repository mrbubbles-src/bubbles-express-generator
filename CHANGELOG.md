# Changelog

All notable changes to this project will be documented in this file.

## [Unreleased]

## [2.0.0] - 2026-12-26

### Upgrading from 1.x

- Use Node.js 22.18+ within 22.x, 24.x or 26.x. Running the generator does not update existing projects.
- The default starter is now HTTP-only. For a database-backed starter with user accounts, select PostgreSQL or MongoDB and enable **User accounts**, or pass `--pg --auth` or `--mongo --auth`.

### Added

- Added Shellby to the standard and learning menus. Press `?` to toggle local tips for the highlighted choice without changing your selection.
- Added `--template` for local and GitHub projects, `--check` for read-only inspection, and optional user-managed registries with `--item` and local aliases. Custom mode never installs dependencies or runs template scripts.
- Documented the [template format](docs/contracts/custom-templates.md), [sharing and review process](docs/guides/custom-templates.md) and an example collection. There is no official registry. Structural validation cannot guarantee the safety of third-party code.
- Added automatic detection of the active Node.js version, optional selection through Extras or `--node`, and matching `.nvmrc`, engine and TypeScript declaration versions.
- Added an HTTP-only starter for both languages, `-y` for fast defaults and `--agents` for scripted setup.
- Added `--learning` and six progressive `--preset` choices for local Express lessons in JavaScript and TypeScript, with MongoDB or PostgreSQL for persistence.
- Added tests for 32 learning configurations and packed lessons with optional database integration checks.
- Made user accounts optional through **Extras → User accounts** or `--auth`. Database projects omit account routes, models, secrets, migrations and dependencies by default. Existing `--no-auth` commands still work.
- Added **Extras → Docker Compose** with a choice between the database alone (`--docker`) and two containers for the database and Express (`--docker-server`). Docker stays off by default.
- Added a development server image that uses the selected Node.js version, installs dependencies during the build, reloads source changes and applies PostgreSQL account migrations on startup.
- Added a project-specific README, unique development secrets for accounts and a PostgreSQL migration for the generated users table.
- Added session lookup and logout, request IDs, configurable log levels and bounded HTTP shutdown before database disconnect.
- Added CLI tests across all 52 profiles and checks that install and build projects from a local npm archive with npm and Bun.
- Added repository skills for writing commits, issues and pull requests. Tests check that they stay out of the npm package and generated projects.

### Changed

- Moved the project guides to [docs](docs/README.md) and consolidated project rules in `AGENTS.md`. The optional starter file contains only a heading. The deprecated `--claude` flag now selects `AGENTS.md`.
- Refreshed the terminal wizard with Clack, grouped extras, timed installation feedback and ordered next steps. Replaced automatic update checks with `--version` and documented the published package name.
- Updated the generator and starter dependencies, including TypeScript 7.1.2, Express 5.3, Vitest 5 and ESLint 10. Supported Node versions are 22.18+ within 22.x, 24.x and 26.x.
- Consolidated duplicated starters into shared files and optional features. Generated apps use native watch mode, Oxlint and Zod. TypeScript builds emit the server to `dist/server.js`.
- Simplified account persistence and validation. Sign-in cookies now last seven days. Usernames and emails are unique, and unused role and verification fields have been removed from the starter schema.

### Fixed

- Fixed `bunx --bun` mistaking Bun's temporary `node` command for the active Node.js installation. The default and `--node current` now follow the local Node version.
- Recorded an explicit npm denial for `fsevents` install scripts in the generator, standard npm starters and PostgreSQL lessons using npm. This resolves the macOS review warning without approving any scripts.
- Preserved `.gitignore` in packaged projects, refused unattended overwrites and kept existing `.git` metadata.
- Reported invalid input and installation failures with nonzero exit codes. Retry commands now use the full target path and correct command order.
- Excluded cookies, headers, query strings and bodies from automatic request logs and kept internal error messages out of API responses.
- Checked the PostgreSQL account schema before accepting requests and made Ctrl+C stop Bun's development watcher after shutdown.

## [1.2.1] - 2026-02-21

### Added

### Changed

- Updated TypeScript template `tsconfig` defaults (`ts-mongo` and `ts-pg`) for modern Node/Express usage: added `lib: ["ES2022"]`, `moduleDetection: "force"`, `isolatedModules`, `exactOptionalPropertyTypes`, `noUncheckedIndexedAccess`, and `noImplicitOverride`; removed redundant strict-mode sub-flags.

- Fixed Bun package-manager profile to keep Vitest test commands (`bunx vitest run` / `bunx vitest`) so generated project tests match the template test suites.

- Aligned JavaScript template logger initialization (`js-mongo` and `js-pg`) with TypeScript templates by conditionally building `pino-http` options so development uses `pino-pretty` transport and non-development passes no custom transport.

- Revised JSDoc across CLI helpers and all JS/TS template variants to match the updated agent instruction standard: comments now focus on intent, usage, expected inputs, and return behavior.

## [1.2.0] - 2026-02-14

### Added

- Full package-manager support with Bun and npm selection:
  - `--pm <bun|npm>` flag
  - `BUBBLES_PM` environment override
  - non-interactive safety check requiring explicit package manager
- Bun-aware generator and scaffold behavior:
  - Bun install path and Bun-specific next-step commands
  - Bun-native script transforms in generated projects
- Optional instruction files in generated project root via interactive prompts:
  - `AGENTS.md`
  - `CLAUDE.md`
  - language-specific sourcing from `templates/agent-instructions/js` and `templates/agent-instructions/ts`
- ESLint support for the root project and all template projects.
- `typecheck` script for TypeScript templates.
- New focused project documentation under `documentation/project-docs/`:
  - `structure.md`
  - `cli-behavior.md`
  - `templates.md`
  - `configuration.md`
  - `testing.md`
  - `dependencies.md`
  - `output-style.md`
  - `contributing.md` (PR description guidelines and checklist).

### Changed

- Hardening of overwrite behavior for `.` target in non-empty directories with explicit destructive confirmation.
- Updated README to document current CLI behavior, safety flow, Bun usage, and optional AGENTS/CLAUDE setup.
- TypeScript lint configuration aligned with project policy:
  `tsconfig` (`noUnusedLocals` / `noUnusedParameters`) remains source of truth
  for unused checks in TS files.
- Expanded `README.md` with:
  - installation options
  - usage examples
  - architecture/folder structure
  - configuration/env docs
  - testing/quality commands
  - contribution and license/credits sections
- Minimal-but-interesting CLI output refresh:
  - removed boxed terminal UI in favor of concise line-based messaging
  - compact one-line update notification output
  - plain help sections (`Usage`, `Flags`, `Examples`)
  - simplified intro and danger-zone copy with unchanged safety behavior
  - concise success summary with signature line:
    `Small scaffold. Big momentum.`
- Updated tests to validate the new help/success output contract.
- Updated README and project docs to match the refreshed CLI UX.
- Removed direct runtime dependency on `boxen`.
- Updated GitHub Actions test workflow to use Node.js 22, deterministic installs via `npm ci`, and explicit lint-before-test CI checks.
- Fixed Bun package-manager profile to keep Vitest test commands (`bunx vitest run` / `bunx vitest`) so generated project tests match the template test suites.
