---
title: "Contributing with Codeberg and Forgejo"
description: "Learn how to fork repositories, use pull requests, and configure SSH remotes on Codeberg and Forgejo instances."
readTime: "7 min read"
updated: "2026-12-20"
difficulty: "Beginner"
order: 5
---
Codeberg and Forgejo let you collaborate on Git repositories using familiar concepts such as forks, branches, issues, and pull requests. The command-line Git workflow is much the same as it is on GitHub, but the hosting platform and some interface labels are different.

## Codeberg vs. Forgejo

[Codeberg](https://codeberg.org/) is a community-run software forge powered by [Forgejo](https://forgejo.org/). Forgejo is free software that projects and organizations can host themselves, so a Forgejo repository may live on a domain other than `codeberg.org`.

You can use Git commands across both services. However, account settings, available features, contribution rules, and permissions are controlled by the particular instance and repository. Always read the target project's contribution guide before opening a pull request.

## The contribution workflow

For a project that accepts contributions through forks, the usual workflow is:

1. Read the issue, contribution guide, license, and any maintainer instructions.
2. Fork the repository using the hosting instance's **Fork** action, if enabled.
3. Clone your fork and create a focused feature branch.
4. Make the change and run the project's checks.
5. Push the branch to your fork.
6. Open a pull request from your fork's branch to the original repository.
7. Respond to review feedback and keep the pull request updated.

> [!INFO] Pull requests are the collaboration mechanism
> Codeberg and Forgejo use the term **pull request**. The review process is broadly similar to a GitHub pull request, although the exact interface and available automation can vary by instance.

## Fork, clone, and configure remotes

Open the upstream project page and use its **Fork** action. After the fork is created, copy its clone URL from the repository page. The following example uses SSH; replace the sample account, repository, and host with your own values.

```bash
# Clone your fork
git clone git@codeberg.org:YOUR_USERNAME/PROJECT.git
cd PROJECT

# Create a branch for one focused change
git switch -c docs/improve-installation-guide

# Add the original project as a second remote
git remote add upstream git@codeberg.org:ORIGINAL_OWNER/PROJECT.git

# Check that origin and upstream point to the right repositories
git remote -v
```

- `origin` should point to your fork, where you can push your branch.
- `upstream` should point to the original project, which you normally fetch from.

If the project uses a different default branch, replace `main` in the commands below with that branch name.

```bash
# Fetch the latest upstream branches
git fetch upstream

# Update your local main branch
git switch main
git pull --ff-only upstream main

# Push the updated main branch to your fork
git push origin main
```

Before editing or committing your contribution, switch back to your feature branch. Replace the example branch name with the branch you created for your work:

```bash
git switch docs/improve-installation-guide
```

If you already have a local clone and only need to change its remote URL, inspect it first with `git remote -v`. Then update the intended remote rather than adding a duplicate:

```bash
git remote set-url origin git@codeberg.org:YOUR_USERNAME/PROJECT.git
```

## Set up SSH authentication

SSH lets Git authenticate with a key pair instead of asking for account credentials on every connection. Set up a separate key for each device where practical, and protect the private key with a passphrase.

### 1. Generate a key pair

On Linux, macOS, or Git Bash for Windows, run:

```bash
ssh-keygen -t ed25519 -a 100 -C "your-email@example.com"
```

Accept the suggested file location or choose a clearly named file. Set a passphrase when prompted. If your environment does not support Ed25519, consult its SSH documentation for a supported key type.

### 2. Add the public key to your account

Display the public key file (the filename ends in `.pub`):

```bash
cat ~/.ssh/id_ed25519.pub
```

Copy the entire public key and add it in your account settings under **SSH / GPG Keys**. On Codeberg, this is available from your user settings. On another Forgejo instance, the menu may have a slightly different name.

> [!WARNING] Never share your private key
> Share only the `.pub` file with the hosting service. Do not upload, paste, or commit the private key (usually the file without `.pub`) to a repository, issue, chat, or support request.

### 3. Verify the host and test the connection

Before your first SSH connection, verify the instance's published SSH host-key fingerprints using its official documentation. Do not accept an unexpected host-key change without checking with the administrator.

For Codeberg, test the connection with:

```bash
ssh -T git@codeberg.org
```

For another Forgejo instance, use the SSH host and username documented by that instance. A successful authentication message may say that shell access is not provided; that is normal for Git hosting services.

## Commit, push, and open a pull request

After editing files, inspect the diff before committing:

```bash
git status
git diff --check
git diff
```

Stage only the files relevant to your change, then commit and push your branch:

```bash
git add path/to/changed-file
git commit -m "docs: improve installation guide"
git push -u origin docs/improve-installation-guide
```

Open the original repository in your browser. Find the pull request action and select your fork and feature branch as the source, with the original repository and its target branch as the destination. Describe the problem, summarize the change, list the checks you ran, and link the related issue when appropriate.

> [!TIP] Keep pull requests easy to review
> Make one focused change per pull request. Do not include unrelated formatting, generated files, or local configuration. If a maintainer requests changes, commit them to the same feature branch and push again; the pull request will update automatically.

## Common problems

| Problem | What to check |
| --- | --- |
| `Permission denied (publickey)` | Confirm that the public key is added to the correct account, the matching private key is available to your SSH agent, and the remote URL uses the expected SSH host. |
| `Repository not found` | Check the owner, repository name, host, and whether your account can access the repository. |
| Push is rejected | Fetch the latest branch state and follow the project's instructions before reconciling divergent commits. Avoid force-pushing to shared branches. |
| Fork action is missing | The instance or repository may disable forks, or your account may not have permission. Ask the maintainers which contribution workflow they accept. |
| Pull request targets the wrong branch | Check the source fork/branch and destination repository/branch before creating it. |

## Further reading

- [Codeberg: Adding an SSH key](https://docs.codeberg.org/security/ssh-key/)
- [Codeberg: Pull requests and Git flow](https://docs.codeberg.org/collaborating/pull-requests-and-git-flow/)
- [Codeberg: Clone and commit via CLI](https://docs.codeberg.org/git/clone-commit-via-cli/)
- [Forgejo: Pull requests and Git flow](https://forgejo.org/docs/latest/user/collaboration/pull-requests-and-git-flow/)
