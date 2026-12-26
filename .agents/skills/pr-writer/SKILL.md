---
name: pr-writer
description: Write, revise, or assess pull request titles and descriptions, including integration and release PRs, and verify issue-closing links.
---

# Pull Request Writer

Help a reviewer understand the problem, resulting behavior, and evidence without reconstructing the development conversation. This skill reviews PR wording and coverage; it does not replace code review.

## Context and requirements

Respect applicable user, organization, and repository instructions. Check relevant AGENTS.md, contribution guidance, and PR templates, including applicable organization defaults. Preserve required sections and disclosures; do not create templates or contribution rules merely to write a PR. Follow repository title and language conventions.

Determine the actual base and head and read the full PR diff. Use commits, linked issues, and discussion for context, and distinguish PR changes from uncommitted or unrelated work. Do not assume the base is dev or main; stacked PRs must describe their own comparison.

## Writing

Lead with the concrete problem and resulting behavior. Explain the cause or implementation choice when it helps review.

Start with a short, unheaded explanation of the problem and intended outcome. For descriptions covering several changes, use `## Changes` and `## Validation` as the default structure. Add focused sections for before/after screenshots, interaction video, or other review-relevant details when useful. Small PRs may remain a few paragraphs; repository templates take precedence. Avoid repeating the opening explanation under each heading.

Write a concise, specific title. Follow repository conventions; otherwise prefer a conventional title with an optional meaningful scope.

Include relevant dependencies, compatibility effects, limitations, and issue references. Describe the final change, omitting development chronology, file inventories, and unsupported claims. Keep titles and descriptions free of temporary WIP/review status, label inventories, agent handoffs, conversation history, and instructions from earlier work sessions. Use a change-focused title instead of "WIP: assigned issues". When updating a PR, consolidate its current behavior and evidence instead of appending a progress log. Preserve material verification gaps, dependencies, and deployment or production prerequisites; those are review context, not conversational noise. Do not change workflow labels merely to clean up the prose.

Do not add agent signatures, generated-by footers, or model/harness attribution by default. Include them only when requested or required by the target repository or organization.

## Labels and readiness

When PR creation or an update is authorized, proactively inspect the repository's existing labels, their descriptions, and applicable workflow rules, then apply appropriate labels as part of that operation. Use a small, meaningful set for change type and affected area based on the full diff; in a monorepo, consider all affected apps and shared packages. Reuse labels by meaning rather than inventing names or copying every issue label. Do not assign ownership or priority without evidence. A text-only drafting request does not authorize label mutations; include proposed labels separately in that case.

Always assess readiness. If implementation, required tests, browser verification, review, or acceptance is incomplete, apply the existing non-ready/blocking label and explain the concrete outstanding evidence in Validation. Reuse an existing equivalent blocker instead of adding synonymous labels. Use review-in-progress labels only while that review is actually running. Green CI alone does not establish readiness when required manual checks remain open. Preserve human-set blockers and unrelated labels; never clear them merely because code was pushed, prose was updated, or checks turned green.

Set a ready-to-merge label only after required evidence and reviews are complete, material blockers are resolved, and the PR author or authorized user explicitly approves readiness. Remove conflicting status labels only when the relevant transition is supported by evidence and authorized; do not overwrite human review ownership. Before any separately authorized merge or auto-merge, re-read labels and current evidence. Do not proceed with unresolved testing or review blockers unless the authorized user explicitly accepts the named remaining gaps. Labels express workflow state; they do not themselves enforce branch protection or grant merge permission.

If no suitable label exists, report the classification gap and propose a name and meaning; create labels only when label maintenance is authorized. Do not silently claim a missing blocker was applied. After creation or an authorized update, read back the PR's labels and verify the intended state. Keep labels out of the PR title and avoid duplicating a label inventory in its body.

## Issue linking

Check related issues against the full PR scope and their acceptance criteria. In the PR body, use `Closes #123` for an issue fully resolved by this PR, or `Closes owner/repository#123` across repositories. Repeat the closing keyword for each issue. Use ordinary references without closing keywords for partial work, background context, and deferred findings. Follow repository templates and verify issue destinations; do not invent references.

Check the repository's actual default branch and the PR base. GitHub interprets closing keywords in PR descriptions only for PRs targeting the default branch. A merge into another branch does not automatically close those issues, and closing intent is not inherited from an earlier PR body.

For an intermediate PR, distinguish fully completed issues from partial or deferred work in its saved body, using ordinary issue references under a concise heading such as `Completed issues for release`. This is durable scope information for the release author, not a progress log. State that closure awaits integration into the default branch.

For every integration or release PR targeting the default branch, reconcile issues before publishing or updating its body. Inspect the PRs included in the actual base-to-head comparison and their issue references, including ordinary references from intermediate PRs; do not rely only on commit messages, an autogenerated release summary, or the current PR's existing links. Read candidate issues and check their acceptance criteria against the included changes and evidence. Build an explicit expected closing set using full repository identity and issue number. Put one plain `Closes #123` or `Closes owner/repository#123` line per fully resolved issue in the release PR body. Keep partial, deferred, and newly discovered work outside that set. Do not blindly close every mentioned issue or assume a linked PR is an issue.

After an authorized creation or body update targeting the default branch, fetch the saved PR and compare the expected closing set with GitHub's `closingIssuesReferences` (for example via `gh pr view --json body,baseRefName,closingIssuesReferences`, or paginated GraphQL). Check for both missing and unintended issue links, using repository identity as well as number; retrieve all pages when needed. A matching body or visible hyperlink alone does not prove closing linkage. If results lag, re-read briefly; investigate and correct mismatches within the authorized editing scope. If verification is unavailable or still mismatched, explicitly report closure as unverified rather than claiming success. Repeat this check before an authorized merge; after that merge, verify the expected issue states before reporting them closed. These checks do not authorize merging, changing the PR base, or manually closing issues.

Reference: [GitHub issue linking documentation](https://docs.github.com/en/issues/tracking-your-work-with-issues/using-issues/linking-a-pull-request-to-an-issue).

## Evidence

Report checks and outcomes accurately. Distinguish passed, failed, not run, and not applicable. Do not infer successful execution from test code, or describe missing tests as unnecessary. Preserve the source and limits of supplied results; do not present another author's report as your own verification.

For measured improvements, identify the baseline and measurement scope. State material verification gaps plainly.

For UI changes, include clear before/after screenshots. For changes involving motion, timing, or interaction, also include a short video showing the behavior. Use comparable states and identify the surface being shown. Capture actual behavior, not mock evidence. Respect existing verification permissions and sanitize private data before sharing. Attach evidence using the destination's supported mechanism; local paths are not usable evidence in a published PR. Keep PR-only media out of source control unless the repository requires otherwise.

If required evidence cannot be obtained within the authorized scope, explicitly identify what is missing and why; do not silently omit it or claim the PR is ready. An unpublished text proposal may document the gap; do not use GitHub Draft status as a fallback.

## Final check

Check the title and body against the full diff and applicable guidance. Remove repetition and verify that claims, links, and evidence agree. Flag unrelated scope rather than hiding it in the description.

When revising an existing PR, preserve useful context and required sections while correcting outdated claims. Writing or assessing a draft does not itself authorize publishing it; honor any publication authorization already given.

## PR creation

Never create a GitHub Draft pull request. When PR creation is authorized, create a regular PR with draft disabled (for example, omit `--draft` with `gh pr create`). Regular status is not a claim that checks passed or permission to merge. Report missing evidence honestly and retain applicable workflow labels. Do not automatically convert existing Draft PRs as part of editing their descriptions.
