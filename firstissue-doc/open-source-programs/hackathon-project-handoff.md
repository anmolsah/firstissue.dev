---
title: "Keep a Hackathon Contribution Useful After Demo Day"
description: "Follow a small team taking a hackathon contribution from maintainer alignment to a clean, reproducible handoff after the event ends."
readTime: "7 min read"
updated: "2026-12-26"
difficulty: "Beginner"
order: 30
---

## Why Most Hackathon Contributions Stall After Demo Day

A weekend hackathon rewards fast prototypes, live demos, and tight deadlines. An open-source repository rewards clear scope, predictable maintenance, and changes that still run weeks later when nobody remembers how the demo laptop was configured.

If you plan the handoff before the event ends, a small contribution can stay helpful long after judging finishes.

### Key Terms

- **Handoff:** The package of code, setup notes, limits, and contact information that lets a maintainer review or continue your work without you in the room.
- **Demo day:** The final presentation window of an event when teams showcase what they built.
- **Co-authored commit:** A Git commit with one or more `Co-authored-by:` trailers so every teammate receives attribution in Git history.
- **Follow-up owner:** One named teammate who agrees to answer review comments during the weeks after the event.

---

## Project Rules vs. Event Rules

Before writing code, separate what the **event** requires from what the **repository** requires:

| Area | Event Rules | Project Rules |
| --- | --- | --- |
| Deadline | Fixed submission cutoff for demos or slides | No event deadline; PRs are merged when ready |
| Scope | Prototypes and mock data are often fine | Must fit repository architecture, tests, and style |
| Review | Judges or mentors give brief event feedback | Maintainers review code, docs, and long-term upkeep |
| Outcomes | Event participation follows organizer terms | Merging a PR never guarantees prizes, selection, or perks |

> [!INFO] Keep Expectations Realistic
> Following both sets of rules helps maintainers evaluate your pull request fairly, but neither an organizer nor a project guide can promise event selection, awards, or automatic merge approval.

---

## Worked Example: From Maintainer Agreement to Handoff

Imagine a three-person team (**Priya**, **Mateo**, and **Sora**) joining a fictional weekend event to contribute to an open-source CLI called `meadow-cli`.

### 1. Agree on a Small Scope First

On Friday evening, Priya comments on an open issue (`#42: Export summary report as CSV`) before coding:

```text
Hi maintainers — Priya, Mateo, and Sora are working together during Civic Hack Weekend.
We'd like to keep the PR focused on adding `--format csv` for existing summary fields,
with unit tests and a short README note. Does that scope fit what you want for #42?
```

The maintainer replies that `--format csv` with deterministic column order is welcome, and asks them to leave custom delimiter flags for a later issue.

### 2. Build a Reproducible Demo Checklist

On Sunday morning, the team verifies that a fresh clone can reproduce their demo without hidden environment variables or local files:

```bash
git clone https://github.com/example-org/meadow-cli.git demo-check
cd demo-check
git checkout feat/csv-summary-export
npm ci
npm test
node bin/meadow.js report --input fixtures/sample-run.json --format csv
```

**Expected result:**

```text
date,tasks_completed,warnings
2026-04-12,14,0
2026-04-13,19,1
```

If every command succeeds from a clean folder, a maintainer can repeat the same check during review.

### 3. Record Authorship and Credit Clearly

When multiple teammates pair on one commit, include `Co-authored-by:` lines at the bottom of the commit message after a blank line:

```bash
git commit -m "feat(report): add CSV export format

Co-authored-by: Mateo Alvarez <mateo@example.com>
Co-authored-by: Sora Takahashi <sora@example.com>"
```

Check the resulting commit log before pushing:

```bash
git log -1 --format=medium
```

**Expected result:** The commit message displays the primary author in the header and both `Co-authored-by:` trailers in the body. Also check whether the project requires a Developer Certificate of Origin (`Signed-off-by:`) or a contributor agreement in `CONTRIBUTING.md`.

### 4. Write a Clear Handoff Note in the Pull Request

Before demo day closes, open a focused pull request containing four short blocks:

```markdown
### Reproducible demo
1. Run `npm ci && npm test`.
2. Run `node bin/meadow.js report --input fixtures/sample-run.json --format csv`.
3. Expected output: header row `date,tasks_completed,warnings` followed by two data rows.

### Credits
- Implemented by @priya-dev, @mateo-dev, and @sora-dev (recorded in commit trailers).

### Known limitations
- Uses comma delimiters only; custom delimiters are deferred to a follow-up issue.
- Does not stream files larger than 50 MB yet.

### Follow-up owner
- @priya-dev will respond to review comments through May 15. If anything sits unaddressed after that, maintainers are welcome to take over or close this PR.
```

> [!TIP] Name One Follow-Up Owner
> When "the whole team" owns a PR, everyone assumes someone else will reply to review feedback. Naming one contact person prevents silent abandonment.

---

## Recovering from a Common Mistake

**Common mistake:** Pushing a rushed demo branch that bundles temporary slides, hardcoded local paths, or skipped tests right before the event deadline.

**How to recover without losing your work:**

1. Leave your hackathon demo branch untouched as a backup (`git branch demo-backup`).
2. Create a clean branch from the repository's default branch (`git checkout -b feat/csv-export-clean main`).
3. Bring over only the relevant code and test files (`git checkout demo-backup -- src/reportCsv.js tests/reportCsv.test.js`).
4. Re-run the reproducible demo checklist and tests, then open or update the PR with your handoff note.

---

## Further Reading

- [GitHub Docs: Creating a commit with multiple authors](https://docs.github.com/en/pull-requests/committing-changes-to-your-project/creating-and-editing-commits/creating-a-commit-with-multiple-authors)
- [Open Source Guides: How to Contribute to Open Source](https://opensource.guide/how-to-contribute/)
- [Developer Certificate of Origin (DCO)](https://developercertificate.org/)
