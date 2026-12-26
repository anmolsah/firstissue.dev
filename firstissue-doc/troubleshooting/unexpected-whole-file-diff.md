---
title: "Diagnose a One-Line Edit That Changes the Whole File"
description: "Tell the difference between a real code change, line-ending conversion, and editor auto-formatting without losing your work or editing global Git settings."
readTime: "7 min read"
updated: "2026-12-26"
difficulty: "Beginner"
order: 30
---

## Why One Line Turns Into 200 Changed Lines

You edit a single word in a file, run `git diff`, and suddenly every line appears deleted and re-added. That noise makes pull requests hard to review and can trigger merge conflicts.

Almost always, the cause is one of two things:

1. **Line-ending changes (`LF` vs. `CRLF`):** Your editor saved Windows-style `\r\n` (`CRLF`) endings in a file that originally used Unix-style `\n` (`LF`), or vice versa.
2. **Automatic formatting:** A format-on-save extension rewrote quotes, indentation, semicolons, or trailing commas across the entire file.

### Key Terms

- **LF (`\n`) and CRLF (`\r\n`):** Invisible characters marking the end of each line. Unix, macOS, and Linux default to `LF`; older Windows tools often write `CRLF`.
- **Whitespace diff:** A diff mode (`git diff -w`) that ignores spacing and line-ending differences so only content edits remain visible.
- **Repository conventions:** Project-level files such as `.editorconfig`, `.gitattributes`, or formatter configs that define how files in that repository should be formatted.

---

## Worked Example: Isolating Your Real Edit

Try this in a small disposable folder to see how Git separates formatting noise from a real one-line edit:

```bash
mkdir diff-demo && cd diff-demo
git init -q
printf 'const label = "Save";\nconst count = 3;\nconst ready = true;\n' > widget.js
git add widget.js && git commit -qm "init"

# Simulate a one-line edit ("Save" -> "Save draft") plus CRLF line endings on every line
printf 'const label = "Save draft";\r\nconst count = 3;\r\nconst ready = true;\r\n' > widget.js
```

### Step 1: Inspect the Normal Diff

```bash
git diff widget.js
```

**Expected result:** Every line looks modified, even `count` and `ready`:

```diff
-const label = "Save";
-const count = 3;
-const ready = true;
+const label = "Save draft";
+const count = 3;
+const ready = true;
```

### Step 2: Isolate Whitespace and Line Endings

Run `git diff -w` (ignore all whitespace differences) and `git diff --ignore-cr-at-eol`:

```bash
git diff -w widget.js
```

**Expected result:** Only your actual edit appears:

```diff
-const label = "Save";
+const label = "Save draft";
```

You can also inspect line-ending metadata directly:

```bash
git ls-files --eol widget.js
```

Look for `i/lf w/crlf`: `i/` is the index (repository) line ending and `w/` is your working tree file. When they disagree, the whole file shows up as changed.

---

## Check Repository Conventions Before Fixing

Before changing how the file is formatted, look for project rules in the repository root:

```bash
ls -a
```

Check these files if they exist:

- **`.gitattributes`** — defines expected line endings (for example, `* text=auto eol=lf`).
- **`.editorconfig`** — defines `end_of_line`, `indent_style`, `indent_size`, and trailing newline rules.
- **Formatter configs** (such as `.prettierrc`, `biome.json`, or `pyproject.toml`) — show whether the project uses a specific formatter or intentionally skips auto-formatting some files.

> [!INFO] Match the Repository, Not Global Defaults
> Avoid changing global settings like `git config --global core.autocrlf ...` just to silence one repository. Global changes affect every other repo on your machine and can create surprise diffs later.

---

## Preserve Your Intended Edit Cleanly

If `git diff -w` confirms only one or two lines carry your real change, keep your work safe while restoring the file's original line endings or style:

1. **Save your minimal diff first** so nothing is discarded:
   ```bash
   git diff -w widget.js > intended.patch
   cat intended.patch
   ```
2. **If the issue is only line endings (`CRLF` vs. `LF`):** Switch the file's line-ending mode in your editor status bar (click `CRLF` and select `LF`) and save. Then run `git diff widget.js` again—only the real line should appear.
3. **If auto-formatting rewrote the whole file:** Save a copy of the edited file outside the repo (or rely on `intended.patch`), temporarily disable format-on-save for that edit, restore the file from `HEAD` (`git restore widget.js`), and re-apply your small patch:
   ```bash
   git restore widget.js
   git apply intended.patch
   rm intended.patch
   git diff widget.js
   ```

**Expected result:** `git diff widget.js` shows only the single intended line change:

```diff
-const label = "Save";
+const label = "Save draft";
```

---

## Recovering from a Common Mistake

**Common mistake:** Running `git checkout -- widget.js` or `git restore widget.js` immediately out of frustration, which permanently deletes your uncommitted work before you saved the intended lines.

**How to recover safely next time:**

- Always inspect `git diff -w` and save a backup patch (`git diff -w > intended.patch`) or create a temporary commit on a scratch branch (`git commit -am "wip"`) before restoring any file.
- If you already created a `wip` commit, you can inspect your change anytime with `git show HEAD -- widget.js` and never lose a line of work.

> [!WARNING] Never Discard Unsaved Changes Blindly
> Commands like `git restore <file>` and `git reset --hard` overwrite uncommitted edits in your working tree. Back up your diff first.

---

## Further Reading

- [Git Documentation: `git-diff` (whitespace and line-ending options)](https://git-scm.com/docs/git-diff)
- [Git Documentation: `gitattributes` (end-of-line handling)](https://git-scm.com/docs/gitattributes)
- [EditorConfig Documentation](https://editorconfig.org/)
