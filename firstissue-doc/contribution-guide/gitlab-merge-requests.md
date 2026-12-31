---
title: "Contributing on GitLab: Merge Requests and glab"
description: "How contributing on GitLab differs from GitHub, and how to open your first merge request with git or the glab CLI"
readTime: "7 min read"
updated: "2026-12-31"
difficulty: "Beginner"
order: 32
---

## Overview

Many open-source projects live on GitLab instead of GitHub, either on `gitlab.com` or on a server of their own. GNOME, for example, uses `gitlab.gnome.org`.

The workflow is the one you already know: fork, branch, commit, push, ask for a review. Mostly the names and the tools change.

> [!INFO] Each GitLab server has its own accounts
> An account on `gitlab.com` does not work on `gitlab.gnome.org`. Check where the project is hosted and sign up there.

## GitHub and GitLab Terms

- **Pull request** on GitHub is a **merge request** (MR) on GitLab. Merge requests are written with an exclamation mark, such as `!42`. Issues use `#42` on both.
- **Organization** is a **group**. Groups can contain other groups, so a project path can be longer, such as `group/subgroup/project`.
- **GitHub Actions** is **GitLab CI/CD**. The configuration is usually in one file, `.gitlab-ci.yml`, in the root of the project.
- **`gh`** is **`glab`**, the command-line tool.

## Step 1: Fork and Clone

1. Open the project page and choose **Fork**.
2. Select your own namespace and create the fork.
3. Clone your fork and add the original project as `upstream`:

```bash
git clone https://gitlab.com/<your-username>/<project>.git
cd <project>
git remote add upstream https://gitlab.com/<group>/<project>.git
```

## Step 2: Commit on a Branch

```bash
# Start from the latest version of the original project
git fetch upstream
git switch -c fix-typo-in-readme upstream/main

# Edit the files, then commit
git add README.md
git commit -m "Fix typo in README"
```

If the project's default branch is not called `main`, use its name instead.

## Step 3: Open the Merge Request

Choose one of these three ways.

### In the Browser

```bash
git push -u origin fix-typo-in-readme
```

Git prints a link that opens the new merge request form. Check that the **target** is the original project and its default branch, not your fork.

### With Push Options

GitLab can create the merge request while you push. You don't need any extra tool:

```bash
# merge_request.create         opens the merge request
# merge_request.target_project is the original project, not your fork
# merge_request.target         is the branch you want to merge into
git push -u origin fix-typo-in-readme \
  -o merge_request.create \
  -o merge_request.target_project=<group>/<project> \
  -o merge_request.target=main
```

> [!TIP] Not finished yet?
> Add `-o merge_request.draft` to open the merge request as a draft. It can't be merged until you mark it as ready.

### With the glab CLI

[`glab`](https://docs.gitlab.com/cli/) is GitLab's official command-line tool. Install it, then sign in once:

```bash
glab auth login
```

Create the merge request from your branch:

```bash
# --fill uses your commit message for the title and description
glab mr create --fill
```

`glab` may ask which project is the base. Choose the original project.

Some other useful commands:

```bash
glab mr list             # open merge requests
glab mr checkout 42      # try merge request !42 on your computer
glab ci status           # pipeline of the current branch
```

## Step 4: Check the Pipeline

If the project has a `.gitlab-ci.yml`, GitLab runs its jobs for your changes. A small file looks like this:

```yaml
stages:
  - test

unit-tests:
  stage: test
  image: node:22
  script:
    - npm ci
    - npm test
```

- `stages` lists the phases in the order they run.
- `unit-tests` is a job. You can choose its name.
- `script` holds the commands. The job fails if one of them fails.

Open the **Pipelines** tab of your merge request and select a failed job to read its log. To fix a problem, commit and push to the same branch. The merge request updates by itself.

> [!WARNING] The pipeline may not start by itself
> Pipelines for a fork usually run in the fork, with your account's CI/CD minutes, and `gitlab.com` may ask new accounts to verify their identity first. If you don't want to do that, say so in the merge request and ask a maintainer to run the pipeline.

## Common Pitfalls

- **The merge request targets your own fork.** Edit it, or close it and create a new one with the original project as the target.
- **The issue doesn't close after merging.** Write `Closes #12` in the description. For an issue in another project, use the full path: `Closes group/project#12`.
- **The branch is out of date.** Update it, then push again:

```bash
git fetch upstream
git rebase upstream/main
# --force-with-lease refuses to overwrite commits you haven't seen
git push --force-with-lease
```

## Learn More

- [Merge requests](https://docs.gitlab.com/user/project/merge_requests/)
- [Push options](https://docs.gitlab.com/topics/git/commit/#push-options)
- [GitLab CLI](https://docs.gitlab.com/cli/)
- [CI/CD YAML syntax](https://docs.gitlab.com/ci/yaml/)
