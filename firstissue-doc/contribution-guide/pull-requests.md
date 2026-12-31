---
title: "Creating Great Pull Requests"
description: "Learn how to write pull requests that get accepted quickly"
readTime: "7 min read"
updated: "5 days ago"
difficulty: "Intermediate"
order: 2
---
A well-written pull request is your chance to clearly communicate your changes and make a great impression on maintainers.

![Anatomy of a great GitHub pull request showing its title, description, linked issue, changed files, testing, screenshots, risks, and CI checks](/docs-images/contribution-guide/pull-request-anatomy.png)

## PR Title Best Practices

- Be specific and descriptive
- Use action verbs (Fix, Add, Update, Remove)
- Reference the issue number if applicable
- Keep it under 50 characters when possible

### Good vs. Bad PR Titles

Name the action and the part of the project it affects. A reviewer should be able to tell what changed from the title alone.

```text
Bad title  | Good title
-----------|---------------------------
Fix bug    | Fix login on small screens
Update     | Add setup steps to README
Tests      | Test empty search results
```

## Writing Your First Pull Request Description

Follow the project's template if one appears when you open the pull request. Otherwise, copy the Markdown below and replace the prompts with details from your change. Remove the screenshots section if the interface looks the same.

```markdown
## What changed
Describe the change in one or two sentences.

## Why
What problem did users encounter?

## How I tested it
List the steps you tried and the results.

## Screenshots
Add before and after images for UI changes.

Closes #<issue-number>
```

> [!TIP] Link the issue
> For issue 123, replace the last line with Closes #123. Use this when the pull request fully resolves the issue. For partial work, write Related to #123 instead.

## Writing a Detailed Description Body

A pull request description is the primary source of context for code reviewers. While the code changes show what was modified, the description explains why the changes were necessary, the design choices made, and how to verify that the implementation is correct.

- Context and Problem: Explain the root cause of the issue or the user need behind the feature. Why was this code written?
- Technical Approach: Describe your implementation strategy. Highlight non-obvious design choices or structural changes in the codebase.
- Verification Steps: Provide detailed instructions on how a reviewer can manually test your changes in their local environment.
- Impact and Risks: List potential edge cases or side effects that this pull request might introduce (e.g. migration requirements, performance impact).

## Linking Issues with Magic Keywords

GitHub and other hosting providers support automatic issue closing when a pull request is merged. By linking pull requests to issues, you keep project boards organized and ensure clean traceability.

To close an issue automatically, use one of the supported keywords followed by the issue reference in your PR description:

- Keywords: close, closes, closed, fix, fixes, fixed, resolve, resolves, resolved
- Local references (same repository): 'Closes #45'
- Cross-repository references (different repository in the same organization): 'Fixes owner/repo#82'

```markdown
## Linked Issues
This pull request implements the requested feature and solves the bug.

Closes #42
```

## Handling CI/CD Failures

Most professional and open source projects run automated validation pipelines (CI/CD) on every pull request. These checks compile the codebase, run styling checks (linters), and execute test suites. A red status check means your PR cannot be merged yet.

### Step 1: Read the Failure Logs

Go to the bottom of the pull request page on GitHub. Locate the failing check, click 'Details', and view the console output to find the exact file name, line number, and error message.

### Step 2: Run Checks Locally

Do not rely on the CI/CD pipeline to test your fixes. Run the verification commands on your local machine to speed up iteration.

```bash
# Run syntax and code formatting checks
npm run lint

# Run unit and integration tests
npm run test

# Build the production bundle to check for transpilation errors
npm run build
```

### Step 3: Commit and Push the Fix

Once you have resolved the error locally, stage, commit, and push your changes to your feature branch. The pull request will automatically update and restart the CI/CD pipeline.
