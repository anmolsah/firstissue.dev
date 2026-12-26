---
title: "Fix a Small Documentation Error Using GitHub's Web Editor"
description: "Walk through editing a Markdown file in the browser, checking the base branch, previewing the diff, and proposing a change safely from a fork or branch."
readTime: "6 min read"
updated: "2026-12-26"
difficulty: "Beginner"
order: 30
---

## When the Browser Editor Is Enough

You do not need to clone a repository or install local build tools to fix a typo, broken link, or unclear sentence in a Markdown file. GitHub's built-in web editor lets you edit a single file, preview the formatted output, inspect the diff, and propose a change directly from your browser.

### Key Terms

- **Base branch:** The target branch you want your change merged into (usually `main` or `docs`).
- **Fork:** Your personal copy of someone else's repository under your own GitHub account.
- **Patch branch:** A short-lived branch (often named `patch-1` by GitHub) created to hold a single browser edit.
- **Diff:** A line-by-line view showing what was removed (red) and added (green).

---

## How Permissions Affect the Flow

What happens when you click the pencil icon (**Edit this file**) depends on your access to the repository:

| Your Access | What GitHub Does Automatically | Where Your Branch Lives |
| --- | --- | --- |
| **Read-only (external contributor)** | Prompts to fork the repository into your account | A new branch (such as `patch-1`) in **your fork** |
| **Write access (maintainer or collaborator)** | Opens the file directly in the repository | A new branch in the **same repository** (choose "Create a new branch" instead of committing straight to `main`) |

> [!INFO] Always Prefer a Pull Request Over Direct Commits
> Even if you have write access to a practice repository, proposing your edit on a separate branch lets you review the diff and run repository checks before merging.

---

## Worked Example: Practicing Safely in a Sandbox Repository

Before editing a live open-source project, practice the workflow in a disposable repository you own (for example, `your-username/docs-sandbox`) and **stop before sending a real PR to an external project**.

### 1. Check the Base Branch First

Open `docs/getting-started.md` in your sandbox repository and look at the branch selector near the top-left of the file view.

- Confirm it shows the repository's default branch (for example, `main`) rather than an old release tag or stale branch.
- Verify that the project's `CONTRIBUTING.md` does not ask documentation changes to target a different branch (such as `develop` or `next`).

### 2. Edit Only the Target Line

Click the **Edit this file** pencil icon. Suppose line 12 reads:

```markdown
Run `npm isntall` to install dependencies.
```

Change only the typo:

```markdown
Run `npm install` to install dependencies.
```

Avoid reformatting nearby paragraphs, changing blank lines, or touching unrelated headings.

### 3. Preview the Rendered File and Diff

Click the **Preview** tab above the editor before committing:

- Check that inline code backticks, links, and headings render as expected.
- Toggle **Show diff** (if available in the preview bar) to verify that only line 12 changed.

**Expected result:** One red line showing `npm isntall` and one green line showing `npm install`, with zero changes elsewhere in the file.

### 4. Propose the Change Without Submitting a Real PR Yet

1. Click **Commit changes...** in the top-right corner.
2. Enter a clear commit title such as `docs: fix npm install typo in getting-started`.
3. Select **Create a new branch for this commit and start a pull request** (or click **Propose changes** when editing a fork).
4. On the **Compare changes** screen, inspect two things:
   - The **base repository & base branch** match what the project expects.
   - The **Files changed** diff at the bottom shows only your intended line.
5. In your practice run, **stop here**—you have verified the full flow without creating noise on any real repository. When you later fix a real issue, fill in the PR template and click **Create pull request**.

---

## Avoiding Accidental Edits

- **Watch trailing newlines:** Do not delete the final newline at the end of a file unless the file already lacks one.
- **Skip browser auto-correct on code blocks:** Grammar extensions can accidentally rewrite code identifiers or CLI flags inside backticks.
- **Check the diff before clicking Create:** The **Files changed** section on the compare page is your final safety net.

---

## Recovering from a Common Mistake

**Common mistake:** Clicking **Propose changes** and realizing on the compare screen that you edited an outdated branch or accidentally modified an extra paragraph.

**How to recover:**

1. **Do not click Create pull request yet.**
2. Navigate to the patch branch in your fork (for example, `your-username/docs-sandbox`, branch `patch-1`).
3. If it was just an extra unwanted line, open the file on `patch-1`, edit it back, and commit the cleanup to the same branch—or delete the unused `patch-1` branch under **Branches** and start fresh from the up-to-date `main` branch.

> [!TIP] Delete Abandoned Practice Branches
> Keeping your fork tidy by deleting unused `patch-*` branches makes future contributions easier to track.

---

## Further Reading

- [GitHub Docs: Editing files in your repository](https://docs.github.com/en/repositories/working-with-files/managing-files/editing-files)
- [GitHub Docs: Editing files in another user's repository](https://docs.github.com/en/repositories/working-with-files/managing-files/editing-files#editing-files-in-another-users-repository)
- [GitHub Docs: Creating a pull request from a fork](https://docs.github.com/en/pull-requests/collaborating-with-pull-requests/proposing-changes-to-your-work-with-pull-requests/creating-a-pull-request-from-a-fork)
