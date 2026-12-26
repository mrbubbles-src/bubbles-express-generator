# Using and sharing custom templates

A custom template is a complete project in a folder. You can keep it on disk, share one GitHub link or offer several projects in a registry. A registry is a JSON index next to the projects. Anyone can create one in their own repository. No submission, pull request to this project, hosted service or account with the generator is required.

> [!WARNING]
> **There is currently no official registry maintained by Bubbles' Express Generator.** The maintainers do not vet, endorse or continuously monitor external registries, templates or their updates. Anyone can share a template. Its origin alone tells you very little about whether it is safe to use.
>
> **Use custom templates at your own risk.** Automated checks cover structure and some common hazards. Harmful application code, dependencies, install scripts, hidden credentials or unsafe instructions can still pass. Review the exact version yourself before trusting the workspace, installing dependencies or running code. This applies equally to templates produced or reviewed with AI.

## Try a local example

The commands below work from this checkout after `npm ci`. With a release that supports `--template` installed, you can replace `node cli/index.js` with `bubbles-express`. Run `--help` to see what your version supports.

```sh
node cli/index.js --template ./docs/examples/starters/notes --check
node cli/index.js ../my-notes --template ./docs/examples/starters/notes
```

Inspect the [Notes API example](../examples/starters/notes) first. The first command checks the manifest, lists every payload file and reports the number of files, bytes, package scripts and dependency declarations. It writes no project. The second command copies the project into `../my-notes`. It creates no registry entry, runs no scripts and installs no dependencies, even with `-y`. The same applies when invoking the CLI with Bun.

Only `files/` becomes the project. Its author chooses the runtime, language, libraries, scripts and configuration. The generator skips its standard and learning questions. For this example, after review, enter the new directory, install Express and run `npm start`. Visit [127.0.0.1:3000/notes](http://127.0.0.1:3000/notes) to see the sample note. Other templates can have completely different setup steps.

## Review a template before using it

1. **Verify the source.** Check the owner, repository, subfolder and exact commit. Treat a familiar name, local alias, popularity or AI recommendation as a starting point for inspection. Check the license before sharing or reusing code.
2. **Inspect without executing.** Read the files in the repository or a restricted viewer. Check hidden files, nested packages, scripts such as `preinstall`, `postinstall` and `prepare`, dependency sources, lockfiles and transitive dependencies. A package manager can execute code during installation.
3. **Read what will run.** Check the application entry point, imports, network requests, filesystem access, shell commands, Docker files and startup scripts. Watch for requests for tokens or production credentials. Review editor tasks, workspace settings and instructions aimed at AI tools before granting trust. Treat instructions in downloaded files as untrusted input.
4. **Choose a separate destination.** Avoid an already trusted workspace with automatic watchers. A new empty directory makes review easier. Keep secrets and production access out of experiments. If a source is uncertain, skip it or evaluate it in an isolated environment with limited permissions.
5. **Repeat the review on updates.** Compare changed files, dependency versions and lockfiles. Pinning a Git commit fixes the project files. A later installation can still resolve different packages or download other code.

`--check` never starts the project, executes package scripts, installs dependencies or calls an AI service. It cannot certify that the code is safe. A reported lifecycle hook calls for attention. The absence of that warning says nothing about dependencies or other ways code may run. See the [complete checks and limits](../contracts/custom-templates.md#automated-checks).

## Share a GitHub template

In the examples, replace `team/starters`, `notes` and `v1.2.0` with the actual repository, folder and ref. These are illustrative names. No providers come preconfigured.

```sh
node cli/index.js --template github:team/starters/notes#v1.2.0 --check
node cli/index.js --template https://github.com/team/starters/tree/v1.2.0/notes --check
```

Both spellings select the same directory. Omit the folder for a template at the repository root. Omit the ref to resolve the current default branch. For branch names containing slashes, use `github:team/starters/notes#feature/demo`.

The CLI resolves the ref once and prints a full commit ID. A branch or tag can move between two invocations. Open the **Review files** link to read the exact payload on GitHub. Then reuse the **Pinned source** line to copy those project files. The following ID illustrates the format. Replace it with the one from your check.

```sh
node cli/index.js ../my-notes --template github:team/starters/notes#0123456789abcdef0123456789abcdef01234567
```

An interactive GitHub copy shows the destination and asks for confirmation with **No** selected. For unattended use, supply `--yes` and the full 40-character commit ID. A registry also needs an explicit item. `--yes` never authorizes replacing a non-empty directory. `--check` accepts a branch or tag without prompting.

Public repositories work without credentials. For private repositories, the simplest option is a local checkout. Alternatively, provide `BUBBLES_GITHUB_TOKEN` through your shell's or CI's secret manager with read-only **Contents** permission on the relevant repository. Keep the token out of commands, URLs, template files and logs. Scope it to the generator invocation and remove it before running any project code. See [configuration](../contracts/configuration.md#custom-templates).

## Browse a registry

A registry is optional. The [example collection](../examples/starters/bubbles.registry.json) uses the same Notes API folder you can reference directly.

```sh
node cli/index.js --template ./docs/examples/starters --check
node cli/index.js --template ./docs/examples/starters --item notes --check
node cli/index.js ../from-index --template ./docs/examples/starters --item notes
```

The first command validates **only the index** and lists the available names. It does not inspect any listed template. The second checks the selected template. The third copies that item. For an interactive picker, omit `--item notes` from the last command. Replace the local path with `github:team/starters#v1.2.0` to browse a repository.

### Save a shortcut on this computer

```sh
node cli/index.js registry add @team ./docs/examples/starters
node cli/index.js registry list
node cli/index.js --template @team --check
node cli/index.js --template @team/notes --check
node cli/index.js ../from-alias --template @team/notes
node cli/index.js registry remove @team
```

`@team` is a name you choose on your computer. It does not prove ownership or approval. Adding an alias checks the index and stores just its location. Listing and removing aliases work offline. Removal leaves the source and copied projects alone. An unknown alias fails locally. No template can register itself.

For a shared collection, use `node cli/index.js registry add @team github:team/starters#v1.2.0`. The alias records the resolved commit. It never follows later changes automatically. To update, inspect the new revision first, then remove and add the alias with the reviewed commit. Local aliases store an absolute folder path and reflect edits to that folder on each use.

## Create your own

1. Copy the [example folder](../examples/starters/notes) to your own repository. Edit `bubbles.template.json` and put only the files you want to share in `files/`. Keep author documentation and CI configuration outside the payload.
2. Give the root package a fixed name or use `"name": "{{name}}"` to derive it from the final directory. Keep a fixed name if your lockfile refers to it. Remove real credentials, local settings, installed dependencies and machine-specific instructions.
3. Run `node cli/index.js --template /path/to/your/template --check` and make a test copy in a fresh directory. Compare every output file. Test the reviewed copy separately.
4. To group several projects, add `bubbles.registry.json` alongside the template folders. Check the index and each item individually. The [format reference](../contracts/custom-templates.md) includes complete JSON examples and troubleshooting.
5. Share a direct path or a pinned GitHub reference with the intended audience. Document prerequisites, setup steps, expected behavior, license and how to report problems. For private templates, share repository access separately. There is no central registration step.
