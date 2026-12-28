---
title: "Review an Untrusted Pull Request Before Running It"
description: "Inspect a PR's description, files, install scripts and workflows before deciding to run it locally."
readTime: "12 min read"
updated: "2026-12-27"
difficulty: "Intermediate"
order: 34
---

## Why read before you run
 
A pull request from someone you do not know is code you have not checked yet. Running it gives that code the same access your user account has: your files, saved logins and network. A PR titled "Fix a typo" can also change what happens when you install dependencies.
 
## Words you will see
 
- **Pull request (PR):** a proposal to merge changes into a repository.
- **Diff:** the lines a change adds and removes.
- **Checkout:** putting a branch's files into a folder on your computer.
- **Install script:** a command a package manager runs automatically during installation.
- **Workflow:** an automation file for GitHub Actions, stored in `.github/workflows/`.
- **Credential:** anything that proves who you are, such as a token, password or SSH key.
 
## Look without checking out
 
This example uses a fictional repository, `octo-example/recipe-box`, and PR `42`. Run these inside your clone of the repository. They show information and do not change your files.
 
```bash
gh pr view 42
gh pr diff 42 --name-only
gh pr diff 42
```
 
The first shows the title, author and description. The second lists changed files. The third shows the changes themselves. Shortened, illustrative output of the second command:
 
```text
README.md
package.json
.github/workflows/test.yml
```
 
`gh pr checkout 42` is different: it puts the PR's code on your computer. Do not run it yet.
 
## What to inspect
 
**Description.** Compare what it claims with what changed. A typo fix should not need to edit `package.json`.
 
**Install scripts.** Look for `preinstall`, `install`, `postinstall` and `prepare`. For example:
 
```diff
+    "postinstall": "node scripts/setup.js"
```
 
This means `npm install` would run `scripts/setup.js`. Read that file too. Also check new or changed dependencies and the lockfile, because dependencies can have their own install scripts.
 
**Other code that runs.** Test files, build settings and task files can all execute commands.
 
**Workflows.** Look for new triggers (especially `pull_request_target`), broader `permissions`, use of `secrets`, unfamiliar actions and commands that download and run something.
 
## Decide
 
Do not run the code on your computer if you see any of these:
 
- A change you cannot explain or understand
- Hidden or encoded text, or downloaded programs
- Scripts that read credentials or send data elsewhere
 
A diff that looks fine is not proof that the code is safe.
 
## If you decide to run it
 
Save your unfinished work first. The `-u` option includes new, untracked files (ignored files are not included).
 
```bash
git stash push -u -m "before reviewing PR 42"
```
 
To keep the PR's files in a separate folder:
 
```bash
git worktree add --detach ../recipe-box-pr-42
cd ../recipe-box-pr-42
gh pr checkout 42 --detach
```
 
> [!CRITICAL] A separate folder is not a sandbox
> Code run in a worktree can still reach your files and credentials.
 
Run untrusted code in a disposable virtual machine or container that has no access to your home folder, tokens, SSH keys or `.env` files. Clearing environment variables alone is not enough, because tools also save logins on disk.
 
Inside that isolated environment, you can install without running install scripts:
 
```bash
npm install --ignore-scripts
```
 
This does not make later commands safe. `npm test` still runs the PR's code.
 
When you finish, get your stashed work back from your original folder with `git stash pop`.
 
## If running it is unsafe
 
Stop and write down what you reviewed, so others know what was and was not checked:
 
```markdown
Reviewed PR #42 by reading the diff only. I did not run it.
 
- Checked: description, changed files, package.json, test.yml
- Concern: a new postinstall script that does not match the typo fix
- Not checked: runtime behavior, tests
- Request: please remove the script or explain why it is needed
```
 
If you believe the PR is malicious, tell a maintainer privately if the project has a security policy.
 
## Common mistake: you checked out too early
 
If you ran `gh pr checkout 42` but executed nothing, switch back to your previous branch:
 
```bash
git switch -
```
 
Then restore your stash if you made one. If you already installed or ran the code, switching branches does not undo it. Disconnect if you suspect harm, revoke exposed tokens and SSH keys from a trusted device, and ask someone experienced for help.
 
## Further reading
 
- [gh pr view](https://cli.github.com/manual/gh_pr_view)
- [gh pr diff](https://cli.github.com/manual/gh_pr_diff)
- [gh pr checkout](https://cli.github.com/manual/gh_pr_checkout)
- [npm scripts](https://docs.npmjs.com/cli/v10/using-npm/scripts)
- [GitHub Actions secure use](https://docs.github.com/en/actions/reference/security/secure-use)
- [git worktree](https://git-scm.com/docs/git-worktree)
 