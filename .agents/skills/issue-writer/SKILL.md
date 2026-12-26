---
name: issue-writer
description: Draft, revise, or create actionable issues, including follow-ups from review findings outside the current feature scope.
---

# Issue Writer

Write a durable task that a maintainer can understand and act on without the original conversation.

## Scope and evidence

Respect applicable user, organization, and repository guidance, contribution rules, issue templates, language, and security-reporting channels. Identify the repository responsible for the required change.

For review follow-ups, compare the finding with the entire agreed feature or work item and full PR diff, not only the latest commit or touched lines. A pre-existing defect may still need fixing to complete the feature. Do not defer necessary feature corrections merely because they are inconvenient or outside the latest patch.

Check the finding against the current relevant code and available evidence. Distinguish observed failures, statically supported mechanisms, and unverified hypotheses. Do not convert a bot claim into a confirmed bug or invent a user impact. Already fixed findings and false positives do not need new bug issues; an unresolved question may warrant an explicitly framed investigation.

Search existing open and relevant closed issues and related PRs before creating an issue. Reuse a matching task; distinguish a recurrence from a previously resolved defect. Group findings when they share a coherent problem and completion goal. Shared files, reviewers, owners, or broad product areas alone are not enough. Use linked tasks for independently actionable work across repositories.

## Writing

Use a specific title describing the failure or intended outcome. Start without a heading: explain what happens, under which conditions, who or what is affected, and why it matters. Introduce code details after that explanation.

For nontrivial issues, use focused sections for evidence, expected behavior, a possible solution, acceptance criteria, and context as needed. Match the repository's language and template. Omit redundant sections; small issues can be shorter.

- Evidence: provide reproduction steps or a traceable code path, relevant revision, and source links. Say whether the result was observed, reported, or inferred from code. Record material verification limits once. Screenshots or videos supplement, not replace, the explanation.
- Expected behavior: describe the intended result and relevant product or permission boundaries.
- Possible solution: include useful reviewer fix suggestions with their source and verification status. Check their fit with current code; label alternatives and untested proposals. Do not present a suggestion as a proven fix or prematurely mandate an implementation.
- Acceptance criteria: specify observable completion conditions and meaningful regression cases. For investigations, define the decision or evidence needed, rather than presupposing a bug or solution.
- Context: link the originating PR and review comments. For deferred findings, briefly explain the boundary of the whole current undertaking. Preserve relevant dependencies and explicit ownership constraints.

Keep the description current and self-contained. Consolidate new information rather than appending a running review log. Preserve source links and unresolved facts, but omit conversation chronology, internal slice names without explanation, agent handoffs, temporary WIP/review status, raw thread identifiers, and repetitive statements about actions not taken. Keep lasting safety, product, and coordination constraints that affect implementation. Do not add agent/model attribution unless requested or required.

Reference the originating PR normally when deferring a finding; do not mark the follow-up as resolved by that PR. Closing linkage belongs in the later PR that actually completes the issue, using the `pr-writer` rules. If implementation first lands in an intermediate branch, preserve the completed issue reference in that PR for release reconciliation; the PR targeting the default branch must explicitly include and verify its own closing linkage.

## Labels and ownership

Read existing labels and their descriptions. Reuse labels by meaning; choose type, priority, and area based on evidence, not automatically from bot severity. Distinguish confirmed bugs from clarification or investigation tasks. Preserve established assignees; do not invent ownership.

When issue creation and label maintenance are authorized, create a missing label only for a real classification gap, with a clear description and a color consistent with existing conventions. For a reusable label in a user-managed organization, also add it to organization default labels through a supported mechanism when authorized. Keep repository-specific labels local. Respect external organizations' policies and permissions.

Organization default labels apply to newly created repositories; they do not synchronize existing repositories. Do not fan out changes to existing repositories unless requested. Verify repository and organization changes separately; report unavailable permissions or unsupported operations without claiming synchronization succeeded.

## Publication and completion

A request for analysis or a draft does not authorize publication. An explicit request to create follow-up issues authorizes that workflow; do not ask for the same permission again. Prepare concrete text and classification before any required approval.

Before publishing, check destination, duplicate candidates, evidence, grouping, labels, and applicable requirements. Do not publish secrets or sensitive personal data; use the repository's private channel for security reports where required. If a creation result is uncertain, check for an existing issue before retrying.

After creation or an authorized update, verify the saved result and return its link with any material remaining limitation. Creating an issue does not fix the finding, authorize implementation, resolve a review thread, or approve a merge.
