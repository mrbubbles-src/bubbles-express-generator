# CLI behavior

## Shellby tips

Press `?` in a standard or learning choice menu to show a tip for the highlighted option. The arrow keys update the tip, Space still toggles extras and Enter confirms. Press `?` again to hide the tip. Tips start hidden on each run. They use local text, including the exercises from the learning presets.

The shortcut matches the typed question mark, so it works with Shift + / on US QWERTY and Shift + ß on German QWERTZ. Text fields accept `?` as input. Custom templates, conflict prompts and unattended runs have no Shellby shortcut.

The portrait needs Unicode, 256 colors and enough room for five extra rows. Smaller terminals get a compact tip. With `NO_COLOR=1`, `TERM=dumb` or `ACCESSIBLE=1` the tip uses a plain text label.

## Standard choices

Interactive runs ask for a project directory, language, database and package manager, skipping values already supplied. The extras prompt combines optional instructions, Node.js selection and, for database projects, user accounts and Docker Compose. Press Space to toggle a selection. Fully specified commands skip optional questions. Use `--agents` to request an instruction file in scripts.

`--yes` or `-y` fills missing choices with `backend`, TypeScript, no database and the package manager for the current runtime. All extras start unchecked. Press Enter to continue without any extras.

User accounts and Docker Compose are independent extras. Each requires a database. With `--auth`, `--docker` or `--docker-server`, the wizard offers only PostgreSQL and MongoDB. Unattended commands with any of these flags require `--pg` or `--mongo`.

Checking **Docker Compose** in Extras opens **What should run in Docker?** before any optional Node.js selection. Press Enter for **Database only** or choose **Database and Express server**. Use `--docker` for the first choice or `--docker-server` for the second to skip this question. If both flags are present, the server is included. The generator never checks for or runs Docker.

Use `--no-auth` to leave the account option out of a partially configured wizard. Combining `--auth` with `--no-auth` is an error. The HTTP-only starter offers neither database extra.

Without a terminal, pass all four choices or use `--yes`. The package manager comes from `--pm`, then `BUBBLES_PM`, then the interactive choice or runtime default. Invalid options, conflicting selectors and incomplete unattended commands fail before writing.

## Project instructions

The optional `AGENTS.md` contains only `# Project instructions`. The deprecated `--claude` flag emits a warning and selects the same file. The generator never adds a separate `CLAUDE.md` or repository skills to a project.

[Claude Code](https://code.claude.com/docs/en/memory#when-claude-code-reads-agents-md) supports `AGENTS.md` directly from v2.1.277. By default a project or parent Claude instruction file can take precedence. Check `/memory` and the **Project instructions** setting if your file is missing. For environments without direct support, you can [import it](https://code.claude.com/docs/en/memory#share-one-file-with-other-coding-tools) manually.

## Learning choices

`--learning` starts the [lesson wizard](../guides/learning.md). The defaults are JavaScript, the current Node version and the runtime's package manager. Ask for the directory and then the preset when missing. Ask for a database only for `database` and `crud`. With `--no-db` the choices stop at `middleware`. With `--pg` or `--mongo` the first available preset is `database`.

A named directory and `--preset` skip the corresponding prompts. An unattended run requires both unless `-y` supplies `backend` and the first compatible preset. An unattended persistent project always requires an explicit database. Use `--node`, `--pm`, `--js`, `--ts` and `--skip-install` as needed. Account, Docker and instruction flags are exclusive to the standard starter. The CLI rejects `--preset` without `--learning`.

## Custom templates

`--template <source>` selects a [complete external project](../guides/custom-templates.md). The positional directory remains the destination. If omitted, the interactive CLI asks for it. With `--yes` the directory defaults to `backend`. For a local copy with closed stdin, give a destination or use `--yes`.

- Use `--check` without a destination for read-only inspection. With a registry this lists and validates the index only. Use `--item <name>` or `@alias/name` to inspect or copy one template. An interactive registry copy offers a picker. Unattended copies always need an explicit item.
- Interactive GitHub copies require confirmation and default to declining. Using `--yes` or closing the terminal requires both `--yes` and a full 40-character commit ID. A saved remote alias supplies this pin. A read-only check can resolve a moving ref.
- The template supplies its own stack. Mixing it with learning, language, runtime, database, Docker, account, instruction or package-manager flags fails before source access. `--skip-install` is redundant. The generator never installs or runs custom code.
- `registry add @alias <source>` saves one user-managed index. `registry list` shows local mappings. `registry remove @alias` deletes one mapping. These commands take no project flags. See [settings](configuration.md#custom-templates) and the [format and validation limits](custom-templates.md).

Custom templates are used at your own risk. There is no official registry. A successful structure check does not imply review, endorsement or protection from harmful code. Ordinary standard and learning commands perform no template lookups.

## Node.js selection

The default follows the active Node installation. Use **Extras → Change Node.js** to pick another release line. This adds a selection only when requested. An unsupported local version also triggers that selection in the wizard.

| Selection | Generated `.nvmrc` | `engines.node` |
| --- | --- | --- |
| Default or `--node current` | Exact active version | Compatible major from the rows below |
| `--node 22` | `22` | `^22.18.0` |
| `--node 24` | `24` | `^24.0.0` |
| `--node 26` | `26` | `^26.0.0` |
| `--node 24.0.0` | `24.0.0` | `^24.0.0` |

Use a major to follow its latest patches in your version manager, or provide a full release to reproduce one environment. The generator checks the format and supported release lines offline. Your version manager resolves the requested release. TypeScript projects use the corresponding major of `@types/node`.

When running Express locally, npm installation is deferred if the active version differs from the requested major or exact release. Select the target with your own version manager in the generated directory, then run `npm install`. The CLI shows the equivalent commands for nvm. With `--docker-server`, the Dockerfile uses the chosen Node version. The generator never changes your global Node installation.

When launched under Bun, the CLI runs `node --version` from PATH for the toolchain, skipping the temporary `node` command that `bunx --bun` puts first. Bun still installs packages and runs the app. If Node is missing, the wizard offers a selection. An unattended Bun project defaults to Node 26 for tooling. An explicit `--node current` requires a supported installation.

## Existing work

A directory containing only `.git` is usable. The generator preserves Git metadata. A non-empty destination requires an interactive choice to rename, cancel or delete existing files. Overwriting the current working directory also requires the exact text `DELETE_CURRENT_DIR`. The CLI refuses to overwrite a non-empty directory in unattended mode or with `--yes`.

For a confirmed overwrite the generator stages the new files, checks for changes to the directory listing and moves the previous entries aside until replacement succeeds. If a move fails, it attempts to restore the previous entries. It refuses target symlinks, Git metadata directories, filesystem roots, home and parent directories. Back up files you need before confirming an overwrite.

## Installation and exit codes

For standard and learning projects the generator runs `npm install` or `bun install` in the project directory unless `--skip-install` or `BUBBLES_SKIP_INSTALL=1` is set, npm needs a Node version switch or the server runs in Docker. In the last case, Compose installs the packages when it builds the image. On a local installation error the generator keeps the project, shows the package manager's diagnostic and prints retry commands. Custom templates always skip installation.

| Code | Meaning |
| --- | --- |
| 0 | Success, help or version |
| 1 | Invalid input, source or retrieval error, unsafe destination, file error or installer failure |
| 130 | Prompt canceled or destructive confirmation refused |

## Terminal output

Clack renders the wizard and installation progress. The small bubble mark identifies the command. Keep labels short enough for narrow terminals and put optional detail in the selection hint. The spinner runs only while the installer is working.

Success output names the project, language, database, enabled accounts, Docker choice, Node version and package manager. The next steps are in execution order. Omit `cd` for the current directory. For a local server, show the version switch only when needed and installation only if skipped. Show the database setting or the database-only Compose command before any migration and startup steps.

With **Database and Express server**, the summary shows `Docker (DB + server)` and the only command after changing directories is `docker compose up --build -d --wait`. The image build installs dependencies, and the server applies any PostgreSQL account migrations at startup.

Piped output uses ordinary lines. Keep command examples copyable and avoid terminal control sequences in scripts. Check the wizard with `NO_COLOR=1`, a narrow terminal and Ctrl+C when changing the display. The [README demo](../../README.md) shows the interactive setup with PostgreSQL, Docker Compose and Node.js 24.

Learning summaries name the stage and point to `GET http://127.0.0.1:3001/`. The PostgreSQL steps include generating and reviewing the migration before applying it.

Custom summaries show the source, GitHub commit if applicable, file and package counts and a review warning. The CLI flags known lifecycle hooks without printing script bodies or offering commands from the template.
