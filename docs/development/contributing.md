# Contributing

## Before opening a PR

To share your own starter, follow the [custom template guide](../guides/custom-templates.md). You can host the project yourself. No PR or central registry submission is needed.

- Open an issue for bugs or feature ideas.
- Run `npm run lint` and `npm test` locally.
- For changes to generated files, run the [packed starter checks](testing.md#packed-starter-checks).
- Keep each PR focused on one change.

## Repository skills

The [commit](../../.agents/skills/commit-writer/SKILL.md), [issue](../../.agents/skills/issue-writer/SKILL.md) and [pull request](../../.agents/skills/pr-writer/SKILL.md) writing guides live in `.agents/skills/`. Keep them outside `cli/` and `templates/` so they stay in the repository. The optional `--agents` file for a new application contains one heading.

## Documentation

Link new guides from [the documentation index](../README.md). Keep user workflows under `docs/guides/`, public behavior under `docs/contracts/`, implementation decisions under `docs/architecture/` and maintenance instructions under `docs/development/`. Keep pending designs in `docs/development/plans/` until their behavior is available.

## JSDoc standard

- Write concise JSDoc for project helpers and template exports.
- Document intent and usage first, then expected inputs and return behavior.
- Avoid comments that only rephrase function names or line-by-line logic.

## PR description guidelines

When creating a pull request, include:

1. **Summary** – What the PR changes and why.
2. **Related issues** – Reference tickets when applicable (e.g. `Closes #123`, `Relates to #456`).
3. **Scope** – Confirm the PR is focused; call out any intentional bundling of changes.
4. **Testing** – Describe tests added/updated or explain why tests are unnecessary.

### Checklist

- [ ] `npm run lint` passes
- [ ] `npm test` passes (or describe manual verification)
