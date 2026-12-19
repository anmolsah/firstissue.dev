---
title: "Writing High-Signal Bug Reports and Feature Requests"
description: "Help maintainers reproduce bugs and evaluate feature ideas with clear context, evidence, and concise steps."
readTime: "8 min read"
updated: "2026-12-20"
difficulty: "Beginner"
order: 4
---
A useful issue gives maintainers enough information to understand the problem, reproduce it, and decide what to do next. A short, specific report is usually more helpful than a long description that leaves out the steps or environment.

Before opening an issue, search the project's existing issues and read its contribution guide. The project may already have a report, a discussion area, a bug-report template, or a preferred way to request features.

## 1. Decide whether to report a bug or request a feature

**Bug report:** Something that should work is failing, behaving inconsistently, or producing an incorrect result.

**Feature request:** You want the project to support a new capability or a different workflow. Explain the user problem and desired outcome rather than prescribing an implementation immediately.

If you are unsure whether something is a bug or a missing feature, describe what you observed and ask a focused question. Avoid presenting an assumption as a confirmed defect.

## 2. Search before opening a new issue

Search open and closed issues using the relevant error message, feature name, or a few distinctive words. Check discussions and documentation too, if the project uses them.

- If an existing issue describes the same problem, add a useful comment rather than creating a duplicate.
- If you have new reproduction steps or environment details, add them to the existing report.
- If a similar issue is closed, check whether it was fixed, intentionally declined, or is still relevant to the current version.

> [!TIP] Add information, not noise
> A helpful comment contributes a new observation, reproduction case, version detail, or test result. Avoid posting only “same issue” or repeatedly asking for updates.

## 3. Write a reproducible bug report

A strong bug report answers four questions:

1. **What did you do?** Give the smallest sequence of actions that triggers the problem.
2. **What did you expect?** Describe the documented or intended result.
3. **What happened instead?** Include the actual result and the exact error, if one appeared.
4. **Where did it happen?** State the relevant software version, operating system, runtime, browser, or other environment details.

### Create a minimal reproduction

Start with the shortest possible example that still shows the failure. Remove unrelated code, private data, large configuration files, and steps that do not affect the result.

```text
1. Install project version 2.4.1.
2. Create a new project using the default configuration.
3. Run the documented `project check` command.
4. Observe that the command exits with an error.
```

Include sample input or a small code snippet when it is necessary to reproduce the issue. Make sure the example is complete enough to understand and does not depend on unpublished local files.

### Separate expected and actual behavior

```markdown
**Expected behavior**
The command completes successfully and reports that the configuration is valid.

**Actual behavior**
The command exits with status 1 and reports that the `output` field is missing.
```

Do not write only “it does not work.” State what you expected to happen and what you observed instead.

### Include useful environment details

Depending on the project, relevant details may include:

- Project release, package version, or commit hash.
- Operating system and version.
- Runtime or toolchain version (for example, Node.js, Python, Java, or Git).
- Browser and version for a browser-specific problem.
- Installation method and relevant optional dependencies.
- Whether the issue occurs in a clean environment or only in an existing setup.

Use commands such as `node --version`, `python --version`, or `git --version` when they help establish the environment. Do not paste a full system inventory if only one version is relevant.

## 4. Attach logs and screenshots carefully

Error output, stack traces, screenshots, and short recordings can help maintainers understand what happened. Include only the part that is relevant and explain what it shows.

- Preserve the exact error text and the first useful stack-trace lines.
- Use a code block for terminal output so formatting is retained.
- Crop screenshots to the relevant application area and add a short explanation.
- Mention whether the output is from a clean run or a retry.
- Redact access tokens, passwords, private URLs, personal data, and other secrets before posting.

> [!WARNING] Never publish credentials or private user data
> Check logs, screenshots, configuration snippets, and URLs before attaching them. If you accidentally expose a secret, revoke or rotate it immediately; deleting the comment alone may not make the secret safe.

If you suspect a security vulnerability, follow the project's private security-reporting instructions instead of publishing exploit details in a public issue.

## 5. Make feature requests actionable

A useful feature request explains the user need before suggesting a solution. Include:

- **Problem:** What task is difficult or impossible today?
- **User and context:** Who encounters the problem, and when?
- **Desired outcome:** What should become possible?
- **Example workflow:** A short scenario showing how the feature would be used.
- **Alternatives:** Any existing workaround and why it is insufficient.
- **Scope:** Whether this is a small improvement or a larger change with trade-offs.

For example, instead of “Add export,” explain which information users need to export, what format or destination is useful, and what they currently do when the feature is unavailable.

Where practical, add acceptance criteria: observable outcomes that a maintainer or tester can check without guessing. Do not assume that a proposed implementation is the only solution. Maintainers may choose a different design to preserve compatibility, security, or project scope.

## 6. Use a clear title and a focused report

Good titles describe the observable problem or the requested outcome.

- **Too vague:** `It is broken`
  **More useful:** `Config validation fails when the optional output path is omitted`
- **Too vague:** `Please help`
  **More useful:** `CLI crashes on Windows when a path contains spaces`
- **Too vague:** `Add feature`
  **More useful:** `Allow exporting filtered results as CSV`
- **Too vague:** `Bug`
  **More useful:** `Search results are empty after changing the language filter`

Keep one issue focused on one problem. If two symptoms have different causes or can be fixed independently, they usually deserve separate reports. If they share one root cause, explain the connection rather than splitting them automatically.

## 7. Copyable bug report template

Use the project's own issue template if one is provided. Otherwise, adapt this example and remove sections that do not apply:

```markdown
## Summary
A short description of the problem.

## Steps to reproduce
1. 
2. 
3. 

## Expected behavior
What should happen?

## Actual behavior
What happened instead? Include the exact error if available.

## Environment
- Project version:
- Operating system:
- Runtime / browser:
- Installation method:

## Additional context
Minimal code sample, relevant logs, or screenshot (with secrets removed).
```

## 8. Copyable feature request template

```markdown
## Problem
What user problem are you trying to solve?

## Proposed outcome
What should users be able to do?

## Example use case
Describe a realistic workflow.

## Current workaround
What do users do today, and why is it insufficient?

## Additional context
Related issues, constraints, or alternatives to consider.
```

## 9. After opening the issue

- Respond politely if maintainers ask for clarification.
- Test proposed workarounds on the version you reported, where possible.
- Add new evidence to the original issue instead of opening repeated reports.
- Do not demand a particular priority or deadline; maintainers may be volunteers.
- If you want to implement the fix, ask whether the project accepts contributions and whether the issue should be assigned before you begin.

> [!INFO] A good report is a collaboration
> The goal is to make the next step clear: reproduce the bug, discuss the need, or decide that no change is required. Clear evidence helps maintainers spend less time guessing and more time improving the project.

## Further reading

- [GitHub Docs: About issues](https://docs.github.com/en/issues/tracking-your-work-with-issues/about-issues)
- [GitHub Docs: Creating an issue](https://docs.github.com/en/issues/tracking-your-work-with-issues/creating-an-issue)
- [GitHub Docs: About issue and pull request templates](https://docs.github.com/en/communities/using-templates-to-encourage-useful-issues-and-pull-requests)
