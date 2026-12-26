---
name: commit-writer
description: Write commit messages when preparing a commit or when asked to draft or revise a commit message.
---

# Commit Writer

Write a precise commit message grounded in the intended change.

## Context and scope

Respect applicable user, organization, and repository commit conventions, including language, types, and scopes. Otherwise use the defaults below.

Analyze the diff intended for this commit, normally the staged diff, and identify its primary purpose. Do not mix staged and unstaged changes or rely only on filenames. If only a supplied diff or description is available, stay within that evidence.

Flag unrelated changes and recommend separate commits rather than hiding them under a vague title. Writing a message does not authorize restaging files, splitting commits, or creating commits.

## Message

Use `<type>: <short summary>`, optionally with a meaningful scope such as `fix(auth): prevent duplicate sessions`. Common types include feat, fix, refactor, docs, chore, test, and perf; follow repository conventions rather than treating this list as exhaustive.

- Use imperative mood: "add validation", not "added validation".
- Keep the first line at 72 characters or fewer by default.
- Describe the main change precisely; avoid vague summaries such as "update stuff".
- Add a short body only when it provides useful supported context about why the change was made or an important consequence.
- Do not invent motivations, behavior, issue references, or implementation details.
