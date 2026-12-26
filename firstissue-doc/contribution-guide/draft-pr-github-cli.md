---
title: "From draft pull request to review with GitHub CLI"
description: "Check the destination, publish a draft safely, inspect checks, and signal when your change is ready for review."
readTime: "6 min read"
updated: "2026-12-26"
difficulty: "Beginner"
order: 31
---

## Overview

A pull request (PR) proposes merging changes from a source branch into a target branch. GitHub CLI, the command-line program whose command is `gh`, lets you create and manage pull requests from a terminal. A draft PR lets maintainers see a work in progress without indicating that the change is ready to merge.

In this guide, imagine you maintain a disposable repository called `your-account/pr-practice`. It has a `main` branch, a `release-demo` branch and a README file. You intend to improve one README sentence on a new branch called `docs/readme` and propose it for `main`. Replace the fictional repository name with a sandbox you own or are authorized to use. Do not run the publishing commands against another project's repository just for practice.

- Base: the destination branch you want the change merged into (here, `main`).
- Head: the source branch that contains the proposed changes (here, `docs/readme`).
- Checks: automated jobs, such as tests and linting, that report whether the proposed revision meets project requirements.

## 1. Check the repository and branches before making a change

From the local clone of your practice repository, run these read-only commands. GitHub CLI must be installed and authenticated for commands that query GitHub; use the official [installation instructions](https://cli.github.com/) and [authentication guide](https://cli.github.com/manual/gh_auth_login) if needed.

```bash
gh auth status
git remote -v
git status --short
git branch --show-current
gh repo view your-account/pr-practice --json nameWithOwner,defaultBranchRef
```

Verify that your clone's `origin` remote points to your practice repository (not an unfamiliar fork or upstream), the checked-out branch is `main`, and no uncommitted files are listed. The final command should show the intended repository under `nameWithOwner` and the branch name under `defaultBranchRef.name`. In this exercise, both your local and remote base should be `main`; in a real project, the maintainers may ask you to target a different base. Do not proceed until the repository and branch agree with your intent.

## 2. Prepare the change locally

Create a topic branch first.

```bash
git switch -c docs/readme
```

Open README.md in your editor and replace the sentence "Start the app." with "Start the app using the setup instructions." Save it, then inspect the change. If your sandbox README has different text, choose one existing sentence and edit only that sentence.

```bash
git diff -- README.md
git add README.md
git diff --cached -- README.md
git commit -m "docs: clarify README setup sentence"
git diff --stat main...HEAD
```

These commands change your local branch, staging area and commit history, but do not publish anything. Expect the final command to list only README.md, with one added and one removed line. If another file appears, stop and investigate before pushing. Avoid including credentials, debug output or unintended files.

## 3. Publish the branch, then create a draft

The next two commands publish changes to GitHub. Verify the destination again and run them only if the sandbox is yours to modify.

```bash
git push -u origin docs/readme
gh pr create -R your-account/pr-practice --base main --head docs/readme --draft --title "docs: clarify README setup sentence" --body "Clarifies one setup sentence. Work in progress; local diff inspected."
```

The first command pushes the committed branch. The second opens a draft PR in the repository selected with `-R` (short for `--repo`). The explicit base and head flags avoid relying on automatically selected branches. The expected result is a URL for a new pull request, whose GitHub page shows that it is a draft.

> [!WARNING] Draft does not mean private
> A draft is visible to people who have access to the target repository. It can trigger automation and notifications. Also, `gh pr create --dry-run` is not a guaranteed read-only operation: the CLI manual says it may still push Git changes.

## 4. Check the PR and read its CI results

Suppose GitHub gave the draft number 7. Substitute your actual PR number in the following commands. These read information from GitHub without editing the PR or starting checks.

```bash
gh pr view 7 -R your-account/pr-practice --json url,isDraft,baseRefName,headRefName
gh pr diff 7 -R your-account/pr-practice
gh pr checks 7 -R your-account/pr-practice
```

Expect the first result to show `isDraft: true`, `baseRefName: "main"` and `headRefName: "docs/readme"`. Inspect the diff for the single intended README change. A practice repository may have no configured checks; that is not evidence that tests passed.

If checks have been configured and are still running, `gh pr checks 7 -R your-account/pr-practice --watch` waits for them to finish. Fix failures based on their logs and the project's instructions, then commit and push to the same head branch. That updates the existing PR. Do not invent successful results or bypass required checks.

## 5. Recover if the base branch is wrong

Imagine the PR view says `baseRefName: "release-demo"` instead of `"main"`. This can cause unrelated commits or changes to appear in the diff. If you have confirmed that PR 7 is your draft in the correct repository and the intended base is `main`, you can change that base without recreating the PR.

```bash
gh pr edit 7 -R your-account/pr-practice --base main
gh pr view 7 -R your-account/pr-practice --json baseRefName,headRefName,isDraft
gh pr diff 7 -R your-account/pr-practice
gh pr checks 7 -R your-account/pr-practice
```

The edit command changes the pull request on GitHub. Expect the base to become `main`, the head to remain `docs/readme`, and the changes to match your intended contribution. Changing the base can remove commits from the comparison, invalidate review comments or require fresh checks. Inspect the result before marking it ready. If the repository itself is wrong, stop rather than trying to fix it by changing its base; verify where your work belongs before replacing the mistaken PR.

## 6. Mark the draft ready for review

When the destination and changes are correct, required checks have passed, and your PR description explains your testing and remaining limitations, tell reviewers that the draft is ready.

```bash
gh pr ready 7 -R your-account/pr-practice
gh pr view 7 -R your-account/pr-practice --json url,isDraft,baseRefName,headRefName
```

The first command updates the draft's review state and may notify code owners. It does not approve or merge the PR. The second command should show `isDraft: false`. Review comments or further required checks may still need attention. Respond respectfully and update the existing branch as needed.

## Web interface alternative

If you prefer not to use the CLI, push your topic branch to your sandbox as described above. On GitHub, open the target repository's Pull requests tab, start a new pull request, check the base and compare (head) branch, and choose Create draft pull request if available. On the draft page, inspect Files changed and Checks. When ready, use Ready for review. To fix a wrong base, use Edit beside the PR title and change the base branch, then inspect the updated diff.

If your repository or plan does not offer draft pull requests, there is no draft checkbox to bypass. Keep your branch local until it is ready, or use a regular pull request only after checking the intended target, change, and tests. Clearly label any unverified work in the description.

## Further reading

- [Creating pull requests with GitHub CLI](https://cli.github.com/manual/gh_pr_create)
- [Inspecting a pull request](https://cli.github.com/manual/gh_pr_view)
- [Viewing a pull request diff](https://cli.github.com/manual/gh_pr_diff)
- [Checking CI status](https://cli.github.com/manual/gh_pr_checks)
- [Changing the base branch with GitHub CLI](https://cli.github.com/manual/gh_pr_edit)
- [Changing the base branch in the web interface](https://docs.github.com/en/pull-requests/how-tos/create-pull-requests/changing-the-base-branch-of-a-pull-request)
- [Marking a draft ready](https://cli.github.com/manual/gh_pr_ready)
