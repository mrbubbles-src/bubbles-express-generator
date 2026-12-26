# Custom template format

See [Using and sharing custom templates](../guides/custom-templates.md) for a walkthrough and a review checklist. Anyone can publish their own templates. Bubbles' Express Generator has no official registry and does not continuously review third-party sources. Automated validation cannot establish that an application, script or dependency is safe. Use external content at your own risk.

## Version 1 layout

A template is a directory with a manifest named `bubbles.template.json` and a directory named `files/`. A registry is an optional parent directory with an index named `bubbles.registry.json`. The [working example](../examples/starters) has this structure.

```text
starters/
  bubbles.registry.json
  notes/
    bubbles.template.json
    files/
      .gitignore
      package.json
      src/
        server.js
```

### Template manifest

```json
{
  "schemaVersion": 1,
  "name": "Notes API",
  "description": "Read notes at GET /notes"
}
```

Both manifests and indexes use UTF-8 JSON objects. `schemaVersion` must be the number `1`. Template `name` is a required nonblank display label of up to 100 characters. An optional `description` can contain up to 240 characters. Both must fit on one line without control characters. Unknown fields, including commands and hooks, are rejected.

### Project files

`files/package.json` must be a UTF-8 JSON object. The following example matches the [sample server](../examples/starters/notes/files/src/server.js).

```json
{
  "name": "{{name}}",
  "private": true,
  "type": "module",
  "scripts": { "start": "node src/server.js" },
  "dependencies": { "express": "^5.3.0" }
}
```

- With the exact value `"name": "{{name}}"` in the root package, the CLI derives a package name from the final directory. For example, `My Notes` becomes `my-notes`. It serializes this package with two-space indentation. A fixed name stays fixed and an omitted name stays absent. Partial placeholders in this field are invalid.
- Each `package.json` is checked as an object. If supplied, `scripts`, `dependencies`, `devDependencies`, `peerDependencies` and `optionalDependencies` must be objects with string values. The summary counts declarations across packages. It does not resolve or inspect downloaded dependencies.
- All other files retain their bytes, including nested packages, lockfiles, binary assets, line endings and literal braces. No built-in layers, substitutions in source code, environment files, project instructions, version settings or generator metadata are added. Empty folders are omitted. Include a regular placeholder such as `.gitkeep` to keep one.
- Files use mode `0644` subject to the system's permissions and umask. Executable bits are dropped. A user can still explicitly run a copied script or invoke it through a tool.

### Registry index

```json
{
  "schemaVersion": 1,
  "templates": [
    { "name": "notes", "path": "notes", "description": "A small Express API for notes" },
    { "name": "shop", "path": "examples/shop" }
  ]
}
```

`templates` contains 1–100 objects. Each needs a unique `name` and a unique `path`. The optional `description` has the same rules as a manifest description. Unknown fields are rejected.

- Item names and local aliases without their `@` prefix use 1–63 lowercase ASCII letters, digits, hyphens or underscores, starting with a letter or digit. Windows device names are reserved.
- Paths are relative to the index. Use slash-separated directory names made of ASCII letters, digits, hyphens, underscores and interior dots. Limit paths to 512 characters and 32 components. Paths must be unique ignoring case. Absolute paths, traversal, links, aliases and URLs cannot redirect an item elsewhere.
- Each selected path must have its own template manifest and payload. The CLI never follows a second index. It reads a GitHub item from the same repository at the same commit as the index. Other items remain unchecked.
- When a directory has both a template and an index, a direct reference selects the template. Use `--item` or a registry alias to select from the index. The index and template manifests themselves stay outside the generated project.

## Automated checks

| Boundary | What the CLI checks |
| --- | --- |
| Metadata | Each manifest or index is limited to 64 KiB. Only supported version 1 fields and types are accepted. |
| Payload | Up to 1,000 entries including directories, 32 levels deep, 5 MiB per file and 20 MiB in total. Decoded source bytes count toward the total. |
| Paths | Relative, printable names, up to 255 bytes per component. No separators within a name, Windows drive or device syntax, trailing spaces or dots, or sibling collisions after Unicode normalization and case folding. |
| File types | Regular files and directories only. No symlinks, junctions, multiply linked local files, devices, submodules or unresolved Git LFS pointers. |
| Local reads | The CLI checks canonical paths and rechecks file identity, size and modification time while reading. The destination must be separate from the source directory and generator settings, including through existing ancestors. |
| Package scripts | The CLI flags known install or preparation hooks and `binding.gyp`. It never runs those scripts, evaluates a template, loads a template plugin or invokes a package manager in custom mode. |
| Destination | The CLI validates the selected project before writing, stages those same bytes and applies the [existing work safeguards](cli-behavior.md#existing-work). |

The [blocked names](../../cli/custom/validation.js) include Git metadata, `node_modules`, common package-manager configuration, CI, hooks, editor tasks, workspace files, agent instructions and local credentials such as `.npmrc`. The checks also reject common AI tool settings such as `.mcp.json`, `.codex/` and `.claude/`. Names starting with `.env` are rejected except for exactly `.env.example`. Keep example values blank. No scanner checks the file contents for secrets. A blocked-name list cannot cover every tool or way code might run.

### GitHub transport

The CLI accepts `github:owner/repository[/folder][#ref]` and HTTPS GitHub repository or `/tree/ref/folder` links. Use the shorthand for refs containing slashes. It rejects credentials in URLs, arbitrary hosts, query strings, unsupported schemes and redirects. For another hosting provider, use a local checkout. Local paths are resolved from the working directory. Use `./@folder` for a literal directory starting with `@`.

The CLI requests only `https://api.github.com`. It resolves a commit once, reads Git trees and fetches each distinct file blob on demand. It checks the response type, file size and Git blob ID and rejects truncated trees. No Git commands, archive extraction, checkout, persistent download cache or background refresh are involved. A pinned commit identifies file content. It does not establish authorship, trust or the future contents of dependency downloads.

Requests run sequentially. The client limits a request to 15 seconds, a run to a two-minute request window and 1,100 requests, and JSON response bodies to 8 MiB each and 64 MiB combined. Blob responses have an additional size bound based on the file size. GitHub API quotas may be lower. A large repository may work better as a local checkout.

## Troubleshooting

| Message or situation | What to do |
| --- | --- |
| Missing manifest | Point at the directory containing `bubbles.template.json`, one level above `files/`. For a collection check `bubbles.registry.json`. |
| Unsupported field | Remove unknown manifest or index fields. Keep scripts in the project's package and document any manual steps separately. |
| Index checked, item unavailable | Run `--template <source> --item <name> --check`. Verify the item's folder, manifest, payload and casing at that exact revision. |
| Unknown registry | Run `registry list`. Add the source explicitly or use the full reference directly. |
| Blocked entry or overlap | Remove the flagged local setting from `files/` or choose a destination outside the source. |
| Unattended GitHub copy refused | Run `--check` without a destination. Review the resolved commit, then copy with that full ID, `--yes` and the item name if applicable. |
| Source unavailable or rate limited | Check the owner, ref and [private access](configuration.md#custom-templates). Wait until the reported reset time or use a local checkout. |
| Cannot read GitHub response | Check network, TLS and proxy settings for the runtime. In a network that requires an environment proxy, use the runtime's supported proxy configuration or a local checkout. |
