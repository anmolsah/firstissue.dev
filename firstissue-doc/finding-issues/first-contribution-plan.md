---
title: "From an easy issue to a first pull request"
description: "Choose a small task, check whether it is available, and send a focused change with evidence."
readTime: "4 min read"
difficulty: "Beginner"
order: 3
---

## How do I start if I don't know a programming language?

Try asking FirstMate for “easy documentation issues” or “beginner issues in community projects.” A useful first contribution might be fixing a broken setup command, checking a code example, or adding a missing troubleshooting step. Choose a problem you can reproduce and describe in one sentence.

If you know a language, ask for it by name. “Find beginner Python issues” is a useful start. Narrow the results with “only trusted repos” or ask for “more”. Community projects, startup organizations, trusted repositories and trending issues are different ways to find work. Popularity alone tells you little about difficulty.

## How do I choose between two good first issues?

Read each issue and the repository's CONTRIBUTING guide. Prefer the one where you can answer all three questions.

1. What is the smallest example that shows the problem?
2. What should change for the user?
3. What command, screenshot or example would show that the fix works?

A ticket asking for a sample configuration to match a documented option is usually easier to verify than one asking for an entire settings redesign. If both issues look unclear, ask a focused question or choose another.

## Is the issue available?

Open the latest issue thread. Check the state, assignees, linked pull requests and recent comments. Search open pull requests for the issue number. Zero comments alone does not establish availability. Some projects welcome a direct pull request. Others require assignment or a maintainer's approval.

If the project asks for a comment, adapt this example.

> I reproduced the missing setup step on a clean checkout. I can update the example and test it on a second checkout. Is anyone already working on this?

## What do I do after choosing an issue?

Open the exact issue inside FirstIssue.dev and review its Contribution Kit. Compare suggested commands and paths with the repository's current documentation. Use the project's required runtime and package manager. Keep secrets out of examples, logs and commits.

Run the documented test or example before making changes. Record what fails. Make one focused change and repeat the same check. Review the staged changes with `git diff --cached` and follow the project's pull request template. Include the issue number, what changed, how you checked it and anything you could not verify.

If another contributor already opened a fix, offer to reproduce or test it. A useful review can be a contribution too.
