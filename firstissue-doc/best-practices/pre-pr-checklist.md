---
title: "Pre-PR Self-Review Checklist"
description: "Check your changes, tests, and pull request description before asking a maintainer for review."
readTime: "5 min read"
updated: "2026-11-29"
difficulty: "Beginner"
order: 4
---

Before opening a pull request (PR), review your work as if you were the maintainer. This helps catch accidental changes and gives reviewers enough context to assess your contribution.

## 1. Confirm the scope

- Read the issue again and compare your changes with its acceptance criteria.
- Follow the repository's contribution guide, including any assignment or approval requirements.
- Keep unrelated refactoring, formatting changes and dependency updates out of the PR.

> [!TIP] One purpose per PR
> A small, focused change is easier to review. Save unrelated improvements for a separate issue or PR.

## 2. Inspect your changes

Run these commands from the repository root:

```bash
git status --short
git diff
git diff --staged
git diff --check
git diff --cached --check
```

The first command lists changed files, including untracked files. The next two show unstaged and staged changes. The final two flag whitespace errors in those changes.

Once you have committed your work, compare your branch with the upstream default branch. For example, if the upstream remote is called origin and its default branch is main:

```bash
git fetch origin
git diff --stat origin/main...HEAD
git diff origin/main...HEAD
```

Replace the remote and branch names to match the repository. If origin points to your fork, use the upstream remote instead. Read the entire diff and make sure it contains only the intended changes.

## 3. Run the project's checks

Use the commands from the contribution guide or CI workflow. For example, in a JavaScript project that defines these scripts:

```bash
npm run lint
npm test
npm run build
```

Run the relevant tests and checks for your changes. For a bug fix, reproduce the original problem and verify that it no longer occurs. For documentation, check examples, links and the rendered page.

> [!WARNING] Report failures honestly
> Do not mark a check as passed if it failed or was not run. Follow the project's submission requirements; if a required check is blocked, explain why and ask the maintainer before submitting.

## 4. Prepare the PR description

- Use a title that describes the change.
- Explain the problem and what your change does.
- Link the relevant issue. Use Closes #123 when the PR fully resolves issue 123 in the same repository; use a regular issue reference for partial work.
- List the exact checks you ran and their results, including any limitations.
- For UI changes, attach relevant before-and-after screenshots or a short recording. Avoid showing private information.
- Disclose assistance when the project's contribution policy requires it. Do not claim review or testing that did not happen.

## Final checklist

- The changes address the agreed issue and contain no unrelated edits.
- The staged and committed diffs have been reviewed.
- Required tests, lint and build checks have passed.
- Documentation and screenshots are updated where relevant.
- The PR description explains the change and records validation accurately.

If any required item is incomplete, resolve it or follow the maintainer's instructions before requesting review.
