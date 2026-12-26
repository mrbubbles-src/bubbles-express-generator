# Project structure

## Generator

- `cli/index.js` orchestrates one run and maps cancellations and errors to exit codes.
- `cli/options.js` parses the argument list, checks mutually exclusive flags and applies environment defaults.
- `cli/node-version.js` detects Node and maps supported releases to engine ranges and versioned types.
- `cli/ui.js` handles prompts, conflict confirmations, progress and next steps.
- `cli/menu.js` handles the built-in choice menus and keeps the tip toggle local to one wizard. `cli/shellby.js` renders the current tip as text or alongside the pixel portrait.
- `cli/project.js` checks destinations, writes the completed files and invokes the package manager.
- `cli/templates.js` builds the common package metadata, selects a renderer and returns a complete in-memory project before writing anything.
- `cli/layers.js` reads trusted built-in files, expands sections and merges package fragments.
- `cli/learning.js` defines the ordered presets, their exercises, file selection and small dependency sets.
- `cli/custom/` handles complete external projects and user-managed indexes before built-in defaults, rendering or installation are applied.

## Custom source boundary

The custom path in `cli/index.js` returns before Node detection, the built-in wizard and the installer. `cli/custom/registry.js` resolves explicit sources or one local alias. `local.js` and `github.js` expose the same directory, file and selection operations. Only the GitHub adapter makes template requests. It uses a fixed API host and pins the repository before choosing an item.

`validation.js` checks metadata and paths. `snapshot.js` collects a bounded map of relative filenames to bytes for the selected template. This is the data used for both the summary and the write. Only the root package name can opt into the shared name normalizer. Built-in layer merging and text expansion would modify external content, so they stay outside this path.

`cli/custom/index.js` reuses directory prompts, cancellation and the staged project writer. It rechecks local source overlap on renames and before copying. The CLI never imports or executes template code, invokes a package manager or registers an alias on the template's behalf. The [format contract](../contracts/custom-templates.md) describes checks and limits. Keep [the documented example](../examples/starters) outside the npm package.

## Editing a starter

Start with `templates/base/` for changes shared by every standard starter. Add language-specific files in `templates/js/` or `templates/ts/`. Database projects also read `templates/pg/` or `templates/mongo/`. Only projects with accounts load the matching language/database directory. Put optional account files in an `auth/` subdirectory of any layer. The generator strips this directory prefix when accounts are enabled and skips those files otherwise.

Each layer's `package.json` contributes scripts and dependencies to one generated manifest. The common JavaScript sources also serve as TypeScript where inference suffices. The generator changes the file extension and substitutes `{{ext}}` in relative imports. Keep explicit type annotations in the TS layers. The file `base/gitignore` becomes `.gitignore` after packaging so npm cannot discard it.

Use `{{name}}`, `{{pm}}`, `{{ext}}`, `{{node}}` and `{{nodeTypes}}` for substitutions. Conditional blocks start and end on their own lines, like `// {{#db}}` and `// {{/db}}` in JavaScript. Omit the comment prefix in Markdown and environment files. Keep blocks independent. The available conditions live in `addStandard` and `addLearning`.

The `docker` option is `false`, `database` or `server`. Both Docker modes load `templates/docker/compose.yaml`. The server choice also loads `templates/docker-server/` for the Dockerfile and build context rules. PostgreSQL projects without accounts get a `drizzle/.gitkeep` in this mode so Docker sees an existing, writable migration directory.

Use `{{dbKey}}` for the connection setting, `{{dbSteps}}` for the README commands, `{{dbHint}}` for startup diagnostics and `{{run}}` to run a package script locally or inside the server container. The CLI and templates share the command order from `databaseSteps` in `cli/options.js`.

Run the CLI into a fresh directory to inspect a project. Template directories are partial inputs. Use the generated project for installs, builds and tests.

## Learning projects

The [learning wizard](../guides/learning.md) and renderer use the same stage table. All stages read `templates/learning/common/` for the server and short README. The first two need no additional application files. The routed projects add a router and exactly one set of controllers from `memory/`, `pg/` or `mongo/`. Middleware starts at the fourth stage. Only CRUD gets ID validation and individual routes.

Learning mode reads the selected versions from the standard package fragments. It shares the Git ignore file and Drizzle config, and uses a separate TypeScript config for type checking without a build. Keep application code, test tooling and production middleware out of the early lessons. Check the actual generated files in both languages before extending a stage.

## Instruction files

The generator's own [AGENTS.md](../../AGENTS.md) and repository skills stay outside the package. Only the standard starter's optional `templates/agent-instructions/AGENTS.md` is packaged. Its single heading leaves conventions to the project owner.

See the [documentation index](../README.md) for CLI contracts and verification steps.
