---
title: "Trace a Visible UI Label to Its Source in an Unfamiliar Repository"
description: "Follow a button label from the browser to repository search, narrow down ambiguous matches, handle translation keys, and verify the component and test locally."
readTime: "7 min read"
updated: "2026-12-26"
difficulty: "Beginner"
order: 30
---

## Start From What You Can See

When you open an unfamiliar frontend repository, the folder tree can feel overwhelming. You do not need to read every file first. Start with a distinctive piece of visible text on the screen—such as a button label, heading, or empty-state message—and trace it step by step to the component and its tests.

### Key Terms

- **Repository search:** Searching across tracked files with `git grep`, `rg` (ripgrep), or GitHub's search bar.
- **Ambiguous match:** A search query that returns matches in docs, tests, fixtures, or multiple unrelated screens.
- **i18n (internationalization) key:** An identifier like `reports.exportButton` used in code so the visible text can live in separate translation files (such as `locales/en.json`).

---

## Worked Example: Tracing an `"Export report"` Button

Imagine you are fixing a spacing bug on the **Export report** button on the `/reports` page of a fictional web app (`harbor-analytics`).

### Step 1: Search the Repository for the Exact Label

Run a case-sensitive search from the repository root using `git grep`:

```bash
git grep -n "Export report"
```

**Sample output (ambiguous result):**

```text
docs/changelog.md:48:- Added Export report button to billing and analytics views.
fixtures/demo-data.json:19:  "cta": "Export report",
src/billing/InvoiceHeader.jsx:27:  <button type="button">Export report</button>
src/reports/ReportToolbar.jsx:42:  <button type="button">Export report</button>
src/reports/__tests__/ReportToolbar.test.jsx:18:  screen.getByRole("button", { name: "Export report" });
```

Notice there are five hits across docs, fixtures, billing, and reports.

### Step 2: Narrow by Path or Language

Since the bug is on the `/reports` screen, filter the search to `src/reports/` or to `.jsx` / `.tsx` source files:

```bash
git grep -n "Export report" -- src/reports/
```

Or using `rg` (ripgrep) filtered by file type:

```bash
rg -n "Export report" -g "*.jsx" src/
```

**Expected result:**

```text
src/reports/ReportToolbar.jsx:42:  <button type="button">Export report</button>
src/reports/__tests__/ReportToolbar.test.jsx:18:  screen.getByRole("button", { name: "Export report" });
```

Now you have both the component (`src/reports/ReportToolbar.jsx`) and its nearby test (`src/reports/__tests__/ReportToolbar.test.jsx`).

---

## Fallback: When the Label Lives in Translation Files

Sometimes searching `src/` for `"Export report"` returns **zero component hits**, and only matches a locale file:

```bash
git grep -n "Export report"
```

```text
locales/en.json:84:  "exportButton": "Export report",
```

When that happens, trace in two hops:

1. Open `locales/en.json` around line 84 to find the full nested key path (for example, `reports.exportButton`).
2. Search `src/` for the translation key instead of the English text:
   ```bash
   git grep -n "reports.exportButton" -- src/
   ```

**Expected result:**

```text
src/reports/ReportToolbar.jsx:42:  <button type="button">{t("reports.exportButton")}</button>
```

> [!TIP] Search Static Fragments if Text Is Dynamic
> If a label includes dynamic data like `"Export 12 reports"`, search for the static word (`"Export"`) or inspect the button's `data-testid`, CSS class, or surrounding heading in browser DevTools.

---

## Step 3: Verify You Found the Right Screen Locally

Before writing a real fix, confirm you are looking at the exact component rendered on the target route:

1. Start the local dev server (check `package.json`, usually `npm run dev`) and open `/reports`.
2. Inspect the nearby test (`src/reports/__tests__/ReportToolbar.test.jsx`) and run it:
   ```bash
   npm test -- src/reports/__tests__/ReportToolbar.test.jsx
   ```
3. Make a tiny temporary verification edit (or check the DOM attributes in DevTools) to confirm `/reports` updates when `ReportToolbar.jsx` changes, then undo the temporary edit before starting your real fix.

---

## Recovering from a Common Mistake

**Common mistake:** Editing `src/billing/InvoiceHeader.jsx` because it appeared first in the search results, then wondering why nothing changed on `/reports`.

**How to recover:**

1. Check what you changed with `git status` and `git diff`.
2. Restore the wrong file cleanly:
   ```bash
   git restore src/billing/InvoiceHeader.jsx
   ```
3. Search for the route path itself (`git grep -n "/reports" -- src/`) to confirm which page imports `ReportToolbar.jsx`, then apply your change in the right component.

---

## Further Reading

- [Git Documentation: `git-grep`](https://git-scm.com/docs/git-grep)
- [ripgrep User Guide](https://github.com/BurntSushi/ripgrep/blob/master/GUIDE.md)
- [GitHub Docs: Understanding GitHub Code Search Syntax](https://docs.github.com/en/search-github/github-code-search/understanding-github-code-search-syntax)
