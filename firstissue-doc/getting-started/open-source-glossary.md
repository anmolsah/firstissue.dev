---
title: "Open-Source Glossary for Beginners"
description: "Plain-English definitions of common Git, GitHub, and open-source contribution terms."
readTime: "6 min read"
updated: "2026-12-20"
difficulty: "Beginner"
order: 4
---

Open-source projects use a lot of terms that can be confusing when you are making your first contribution. Use this glossary as a quick reference while reading issues, contribution guides, and pull-request discussions.

## Glossary

### Branch
A separate line of development inside a Git repository. Contributors usually create a branch for one change so their work can be reviewed before it is merged.

### Changelog
A file that records notable changes between project releases. It helps users and maintainers understand what was added, fixed, changed, or removed.

### Cherry-pick
A Git command that applies one existing commit from another branch onto your current branch. It is useful when you need a specific change without merging the entire source branch.

### Clone
A local copy of a remote Git repository, usually created with `git clone`. A clone includes the repository's Git history, not just the latest files.

### Commit
A saved snapshot of changes in Git, identified by a unique hash and accompanied by a message. A commit records work in your local repository; it does not automatically send that work to GitHub.

### Conflict
A situation where Git cannot automatically combine changes, often because two branches changed the same part of a file. A contributor must inspect the affected files, choose the intended result, and complete the merge or rebase.

### Draft pull request (Draft PR)
A pull request marked as not ready for final review. It lets contributors share work in progress and invite early feedback without signalling that the change is complete.

### Fork
A copy of another GitHub repository under your own GitHub account or organization. Contributors commonly make changes in their fork and propose them back to the original repository through a pull request.

### Issue
A discussion or tracking item on a repository, often used to report a bug, request a feature, ask a question, or coordinate a task. Read the description and existing comments before starting work.

### Label
A tag attached to an issue or pull request to describe its type, priority, status, or suitability for contributors. Examples include `bug`, `documentation`, `help wanted`, and `good first issue`.

### Maintainer
A person or team responsible for guiding a project, reviewing contributions, managing releases, and looking after the repository. Maintainers may have different levels of permission and are not necessarily the original authors.

### Merge
The process of combining changes from one branch into another. When a pull request is merged, its proposed changes become part of the target branch.

### Origin
The conventional name Git gives to the remote repository from which a local repository was cloned. If you cloned your own fork, `origin` normally points to your fork, not the original project.

### Pull request (PR)
A request to review and integrate changes from one branch into another on GitHub. A PR provides a place to discuss the diff, run checks, request changes, and approve the work before merging.

### Rebase
A Git operation that replays commits on top of a different base commit, often to update a feature branch with the latest target-branch changes. Rebasing can change commit hashes, so avoid rebasing commits that other people are already using unless the team agrees.

### Remote
A named reference to a repository hosted elsewhere, such as GitHub. A local repository can have multiple remotes, commonly `origin` for your fork and `upstream` for the original project.

### Repository (repo)
A project workspace tracked by Git. A repository contains files and their version history, and on GitHub it can also include issues, pull requests, discussions, releases, and project settings.

### Stash
A Git feature for temporarily putting aside uncommitted changes so you can switch tasks or branches. Stashed changes are kept locally until you apply or pop them.

### Upstream
The conventional name contributors often give to the original repository that their fork came from. Fetching from `upstream` lets you bring the original project's latest changes into your local workflow.

> [!TIP] Remember the fork workflow
> In a common GitHub contribution setup, `origin` points to your fork and `upstream` points to the original repository. Check `git remote -v` rather than assuming the names or URLs are correct.
