---
title: "When a first pull request fails checks or needs changes"
description: "Read CI failures, reproduce a specific check and respond to a maintainer without starting over."
readTime: "3 min read"
difficulty: "Beginner"
order: 20
---

## My pull request has a red check. Where do I start?

Open the failed job and find the first failed step. A final exit code gives much less information than the first error. Save the job name, the failing command and a few relevant lines. Remove credentials, private URLs and personal information before asking for help.

- **Waiting for approval** means the workflow or deployment may need a maintainer's permission. Ask politely if they need anything from you. Never request secrets or elevated access.
- **Dependency installation failed** means the test might never have started. Compare the runtime and package manager with the lockfile and CI configuration.
- **Formatting or lint failure** usually points to a file and line. Run the project's documented check. Review the diff before committing automatic fixes.
- **Test failed** means you should compare the expected result, actual result and smallest input that reproduces the failure. Run the same test on an unchanged checkout if you suspect a pre-existing problem.

## How do I respond to requested changes?

Read every comment before editing. If an instruction is ambiguous, restate the behavior you intend to implement and ask whether it meets the maintainer's goal. Separate unrelated suggestions into a follow-up issue if the maintainer agrees.

Check your branch with `git status --short --branch`. Update the same pull request branch, run the focused check again, and push a new commit following the repository's contribution policy. Avoid rewriting public history unless the project specifically requests it.

A useful reply names the change and the evidence.

> I added a test for an empty search result. It failed before the fix and now passes. I also ran the search tests locally. I couldn't reproduce the Windows job, so I will check the next CI run.

## What if my pull request has no response?

Read the project's review guidelines, check whether maintainers asked for changes, and make sure the pull request is ready for review. Follow the project's normal waiting period. Send one concise follow-up with a link and any new evidence. Avoid tagging multiple unrelated maintainers.
