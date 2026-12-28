import { externalGuides } from './kb/external-guides.mjs';
import { appendFileSync } from 'node:fs';
import { setTimeout as delay } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import { fetchSource, MissingDocument, TemporarySourceError, summarizeRun } from './kb/source-fetch.mjs';
import process from 'process';
import { documentRecord, prepareDocuments, splitText } from './kb/indexing.mjs';

// =============================================================================
// TARGET LIST — All documentation URLs to scrape and index
// =============================================================================
export const TARGETS = [
  ...externalGuides,
  // ─── Git Command Manuals (git-scm.com/docs) ──────────────────────────────
  { url: 'https://git-scm.com/docs/git-commit',      type: 'git-scm', category: 'Git Commands' },
  { url: 'https://git-scm.com/docs/git-push',        type: 'git-scm', category: 'Git Commands' },
  { url: 'https://git-scm.com/docs/git-pull',        type: 'git-scm', category: 'Git Commands' },
  { url: 'https://git-scm.com/docs/git-rebase',      type: 'git-scm', category: 'Git Commands' },
  { url: 'https://git-scm.com/docs/git-merge',       type: 'git-scm', category: 'Git Commands' },
  { url: 'https://git-scm.com/docs/git-clone',       type: 'git-scm', category: 'Git Commands' },
  { url: 'https://git-scm.com/docs/git-init',        type: 'git-scm', category: 'Git Commands' },
  { url: 'https://git-scm.com/docs/git-add',         type: 'git-scm', category: 'Git Commands' },
  { url: 'https://git-scm.com/docs/git-branch',      type: 'git-scm', category: 'Git Commands' },
  { url: 'https://git-scm.com/docs/git-checkout',    type: 'git-scm', category: 'Git Commands' },
  { url: 'https://git-scm.com/docs/git-stash',       type: 'git-scm', category: 'Git Commands' },
  { url: 'https://git-scm.com/docs/git-log',         type: 'git-scm', category: 'Git Commands' },
  { url: 'https://git-scm.com/docs/git-diff',        type: 'git-scm', category: 'Git Commands' },
  { url: 'https://git-scm.com/docs/git-reset',       type: 'git-scm', category: 'Git Commands' },
  { url: 'https://git-scm.com/docs/git-remote',      type: 'git-scm', category: 'Git Commands' },
  { url: 'https://git-scm.com/docs/git-fetch',       type: 'git-scm', category: 'Git Commands' },
  { url: 'https://git-scm.com/docs/git-cherry-pick', type: 'git-scm', category: 'Git Commands' },
  { url: 'https://git-scm.com/docs/git-tag',         type: 'git-scm', category: 'Git Commands' },
  { url: 'https://git-scm.com/docs/git-worktree',    type: 'git-scm', category: 'Git Commands' },
  { url: 'https://git-scm.com/docs/git-bisect',      type: 'git-scm', category: 'Git Commands' },
  { url: 'https://git-scm.com/docs/git-reflog',      type: 'git-scm', category: 'Git Commands' },
  { url: 'https://git-scm.com/docs/git-submodule',   type: 'git-scm', category: 'Git Commands' },
  { url: 'https://git-scm.com/docs/git-blame',       type: 'git-scm', category: 'Git Commands' },

  // ─── GitHub CLI Manuals (cli.github.com/manual) ───────────────────────────
  { url: 'https://cli.github.com/manual/gh_pr_create',    type: 'gh-cli', category: 'GitHub CLI' },
  { url: 'https://cli.github.com/manual/gh_pr_view',      type: 'gh-cli', category: 'GitHub CLI' },
  { url: 'https://cli.github.com/manual/gh_repo_fork',    type: 'gh-cli', category: 'GitHub CLI' },
  { url: 'https://cli.github.com/manual/gh_issue_create', type: 'gh-cli', category: 'GitHub CLI' },
  { url: 'https://cli.github.com/manual/gh_issue_list',   type: 'gh-cli', category: 'GitHub CLI' },
  { url: 'https://cli.github.com/manual/gh_issue_view',   type: 'gh-cli', category: 'GitHub CLI' },
  { url: 'https://cli.github.com/manual/gh_pr_checkout',  type: 'gh-cli', category: 'GitHub CLI' },
  { url: 'https://cli.github.com/manual/gh_pr_merge',     type: 'gh-cli', category: 'GitHub CLI' },
  { url: 'https://cli.github.com/manual/gh_pr_list',      type: 'gh-cli', category: 'GitHub CLI' },
  { url: 'https://cli.github.com/manual/gh_repo_clone',   type: 'gh-cli', category: 'GitHub CLI' },

  // ─── GitHub Docs (docs.github.com — uses Markdown API) ────────────────────
  { url: 'https://docs.github.com/en/pull-requests/collaborating-with-pull-requests/proposing-changes-to-your-work-with-pull-requests/creating-a-pull-request',
    type: 'github-docs', category: 'GitHub Docs' },
  { url: 'https://docs.github.com/en/pull-requests/collaborating-with-pull-requests/proposing-changes-to-your-work-with-pull-requests/about-pull-requests',
    type: 'github-docs', category: 'GitHub Docs' },
  { url: 'https://docs.github.com/en/pull-requests/collaborating-with-pull-requests/reviewing-changes-in-pull-requests/commenting-on-a-pull-request',
    type: 'github-docs', category: 'GitHub Docs' },
  { url: 'https://docs.github.com/en/pull-requests/collaborating-with-pull-requests/incorporating-changes-from-a-pull-request/merging-a-pull-request',
    type: 'github-docs', category: 'GitHub Docs' },
  { url: 'https://docs.github.com/en/pull-requests/collaborating-with-pull-requests/reviewing-changes-in-pull-requests/about-pull-request-reviews',
    type: 'github-docs', category: 'GitHub Docs' },
  { url: 'https://docs.github.com/en/get-started/exploring-projects-on-github/contributing-to-a-project',
    type: 'github-docs', category: 'GitHub Docs' },
  { url: 'https://docs.github.com/en/get-started/using-github/github-flow',
    type: 'github-docs', category: 'GitHub Docs' },
  { url: 'https://docs.github.com/en/repositories/creating-and-managing-repositories/cloning-a-repository',
    type: 'github-docs', category: 'GitHub Docs' },
  { url: 'https://docs.github.com/en/authentication/connecting-to-github-with-ssh/generating-a-new-ssh-key-and-adding-it-to-the-ssh-agent',
    type: 'github-docs', category: 'GitHub Docs' },
  { url: 'https://docs.github.com/en/authentication/managing-commit-signature-verification/signing-commits',
    type: 'github-docs', category: 'GitHub Docs' },
  { url: 'https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/licensing-a-repository',
    type: 'github-docs', category: 'GitHub Docs' },
  { url: 'https://docs.github.com/en/issues/tracking-your-work-with-issues/creating-an-issue',
    type: 'github-docs', category: 'GitHub Docs' },
  { url: 'https://docs.github.com/en/get-started/git-basics/set-up-git',
    type: 'github-docs', category: 'GitHub Docs' },
  { url: 'https://docs.github.com/en/get-started/getting-started-with-git/ignoring-files',
    type: 'github-docs', category: 'GitHub Docs' },
  { url: 'https://docs.github.com/en/actions/writing-workflows/quickstart',
    type: 'github-docs', category: 'GitHub Docs' },
  { url: 'https://docs.github.com/en/codespaces/getting-started/quickstart',
    type: 'github-docs', category: 'GitHub Docs' },

  // ─── Open Source Guides (opensource.guide) ─────────────────────────────────
  { url: 'https://opensource.guide/how-to-contribute/',  type: 'opensource-guide', category: 'Open Source Guides' },
  { url: 'https://opensource.guide/starting-a-project/', type: 'opensource-guide', category: 'Open Source Guides' },
  { url: 'https://opensource.guide/best-practices/',     type: 'opensource-guide', category: 'Open Source Guides' },
  { url: 'https://opensource.guide/finding-users/',      type: 'opensource-guide', category: 'Open Source Guides' },
  { url: 'https://opensource.guide/code-of-conduct/',    type: 'opensource-guide', category: 'Open Source Guides' },
  { url: 'https://opensource.guide/getting-paid/',       type: 'opensource-guide', category: 'Open Source Guides' },

  // ─── Pro Git Book (git-scm.com/book) ──────────────────────────────────────
  { url: 'https://git-scm.com/book/en/v2/Git-Branching-Branching-Workflows',      type: 'git-book', category: 'Pro Git Book' },
  { url: 'https://git-scm.com/book/en/v2/Distributed-Git-Contributing-to-a-Project', type: 'git-book', category: 'Pro Git Book' },
  { url: 'https://git-scm.com/book/en/v2/Git-Tools-Interactive-Staging',           type: 'git-book', category: 'Pro Git Book' },
  { url: 'https://git-scm.com/book/en/v2/Git-Tools-Stashing-and-Cleaning',        type: 'git-book', category: 'Pro Git Book' },
  { url: 'https://git-scm.com/book/en/v2/Git-Tools-Rewriting-History',            type: 'git-book', category: 'Pro Git Book' },
  { url: 'https://git-scm.com/book/en/v2/Git-Branching-Basic-Branching-and-Merging', type: 'git-book', category: 'Pro Git Book' },
  { url: 'https://git-scm.com/book/en/v2/Git-Basics-Tagging',                     type: 'git-book', category: 'Pro Git Book' },
  { url: 'https://git-scm.com/book/en/v2/Git-Basics-Undoing-Things',              type: 'git-book', category: 'Pro Git Book' },
  { url: 'https://git-scm.com/book/en/v2/Git-Basics-Git-Aliases',                 type: 'git-book', category: 'Pro Git Book' },

  // ─── GitHub Docs — forking / contributing workflow (Markdown API) ─────────
  { url: 'https://docs.github.com/en/get-started/quickstart/fork-a-repo',
    type: 'github-docs', category: 'GitHub Docs' },
  { url: 'https://docs.github.com/en/pull-requests/collaborating-with-pull-requests/working-with-forks/about-forks',
    type: 'github-docs', category: 'GitHub Docs' },
  { url: 'https://docs.github.com/en/pull-requests/collaborating-with-pull-requests/working-with-forks/syncing-a-fork',
    type: 'github-docs', category: 'GitHub Docs' },
  { url: 'https://docs.github.com/en/pull-requests/collaborating-with-pull-requests/addressing-merge-conflicts/about-merge-conflicts',
    type: 'github-docs', category: 'GitHub Docs' },
  { url: 'https://docs.github.com/en/pull-requests/collaborating-with-pull-requests/addressing-merge-conflicts/resolving-a-merge-conflict-on-github',
    type: 'github-docs', category: 'GitHub Docs' },
  { url: 'https://docs.github.com/en/pull-requests/collaborating-with-pull-requests/addressing-merge-conflicts/resolving-a-merge-conflict-using-the-command-line',
    type: 'github-docs', category: 'GitHub Docs' },
  { url: 'https://docs.github.com/en/pull-requests/collaborating-with-pull-requests/proposing-changes-to-your-work-with-pull-requests/changing-the-stage-of-a-pull-request',
    type: 'github-docs', category: 'GitHub Docs' },
  { url: 'https://docs.github.com/en/pull-requests/collaborating-with-pull-requests/proposing-changes-to-your-work-with-pull-requests/about-branches',
    type: 'github-docs', category: 'GitHub Docs' },
  { url: 'https://docs.github.com/en/issues/tracking-your-work-with-issues/about-issues',
    type: 'github-docs', category: 'GitHub Docs' },
  { url: 'https://docs.github.com/en/issues/tracking-your-work-with-issues/linking-a-pull-request-to-an-issue',
    type: 'github-docs', category: 'GitHub Docs' },
  { url: 'https://docs.github.com/en/issues/using-labels-and-milestones-to-track-work/managing-labels',
    type: 'github-docs', category: 'GitHub Docs' },
  { url: 'https://docs.github.com/en/pull-requests/committing-changes-to-your-project/creating-and-editing-commits/about-commits',
    type: 'github-docs', category: 'GitHub Docs' },
  { url: 'https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/about-readmes',
    type: 'github-docs', category: 'GitHub Docs' },
  { url: 'https://docs.github.com/en/communities/setting-up-your-project-for-healthy-contributions/setting-guidelines-for-repository-contributors',
    type: 'github-docs', category: 'GitHub Docs' },
  { url: 'https://docs.github.com/en/discussions/quickstart',
    type: 'github-docs', category: 'GitHub Docs' },

  // ─── Open Source Guides — remaining chapters (opensource.guide) ────────────
  { url: 'https://opensource.guide/leadership-and-governance/', type: 'opensource-guide', category: 'Open Source Guides' },
  { url: 'https://opensource.guide/metrics/',                   type: 'opensource-guide', category: 'Open Source Guides' },
  { url: 'https://opensource.guide/legal/',                     type: 'opensource-guide', category: 'Open Source Guides' },
  { url: 'https://opensource.guide/building-community/',        type: 'opensource-guide', category: 'Open Source Guides' },
  { url: 'https://opensource.guide/maintaining-balance-for-open-source-maintainers/',       type: 'opensource-guide', category: 'Open Source Guides' },

  // ─── Raw Markdown specs & guides (clean .md, no HTML parsing) ──────────────
  { url: 'https://raw.githubusercontent.com/semver/semver/master/semver.md',
    type: 'raw-md', category: 'Specs & Conventions', title: 'Semantic Versioning (SemVer) Specification' },
  { url: 'https://raw.githubusercontent.com/firstcontributions/first-contributions/main/README.md',
    type: 'raw-md', category: 'Specs & Conventions', title: 'First Contributions — Beginner Git/GitHub Guide' },
  { url: 'https://raw.githubusercontent.com/conventional-commits/conventionalcommits.org/master/content/v1.0.0/index.md',
    type: 'raw-md', category: 'Specs & Conventions', title: 'Conventional Commits 1.0.0 Specification' },
  { url: 'https://raw.githubusercontent.com/olivierlacan/keep-a-changelog/main/README.md',
    type: 'raw-md', category: 'Specs & Conventions', title: 'Keep a Changelog Guide & Specification' },

  // ─── GitLab Official Docs (raw Markdown from gitlab-org/gitlab) ──────────
  { url: 'https://gitlab.com/gitlab-org/gitlab/-/raw/master/doc/user/project/repository/forking_workflow.md',
    type: 'gitlab-md', category: 'GitLab Docs', title: 'GitLab — Project Forking Workflow' },
  { url: 'https://gitlab.com/gitlab-org/gitlab/-/raw/master/doc/user/project/merge_requests/_index.md',
    type: 'gitlab-md', category: 'GitLab Docs', title: 'GitLab — Merge Requests Overview' },
  { url: 'https://gitlab.com/gitlab-org/gitlab/-/raw/master/doc/user/project/merge_requests/creating_merge_requests.md',
    type: 'gitlab-md', category: 'GitLab Docs', title: 'GitLab — Creating Merge Requests' },
  { url: 'https://gitlab.com/gitlab-org/gitlab/-/raw/master/doc/user/project/merge_requests/reviews/_index.md',
    type: 'gitlab-md', category: 'GitLab Docs', title: 'GitLab — Reviewing Merge Requests' },
  { url: 'https://gitlab.com/gitlab-org/gitlab/-/raw/master/doc/user/project/merge_requests/conflicts.md',
    type: 'gitlab-md', category: 'GitLab Docs', title: 'GitLab — Resolving Merge Conflicts' },
  { url: 'https://gitlab.com/gitlab-org/gitlab/-/raw/master/doc/topics/git/git_rebase.md',
    type: 'gitlab-md', category: 'GitLab Docs', title: 'GitLab — Git Rebase & Force Push' },
  { url: 'https://gitlab.com/gitlab-org/gitlab/-/raw/master/doc/ci/quick_start/_index.md',
    type: 'gitlab-md', category: 'GitLab Docs', title: 'GitLab CI/CD — Quick Start (.gitlab-ci.yml)' },
  { url: 'https://gitlab.com/gitlab-org/gitlab/-/raw/master/doc/user/project/repository/branches/protected.md',
    type: 'gitlab-md', category: 'GitLab Docs', title: 'GitLab — Protected Branches' },
  { url: 'https://gitlab.com/gitlab-org/gitlab/-/raw/master/doc/development/contributing/merge_request_workflow.md',
    type: 'gitlab-md', category: 'GitLab Docs', title: 'GitLab — Contributor Merge Request Workflow' },

  // ─── Additional GitHub Docs (Actions, PR checkout, Releases, Supply Chain) ─
  { url: 'https://docs.github.com/en/actions/how-tos/monitor-workflows/use-workflow-run-logs',
    type: 'github-docs', category: 'GitHub Docs' },
  { url: 'https://docs.github.com/en/pull-requests/collaborating-with-pull-requests/reviewing-changes-in-pull-requests/checking-out-pull-requests-locally',
    type: 'github-docs', category: 'GitHub Docs' },
  { url: 'https://docs.github.com/en/repositories/releasing-projects-on-github/about-releases',
    type: 'github-docs', category: 'GitHub Docs' },

  // ─── Forgejo / Codeberg Docs ──────────────────────────────────────────────
  { url: 'https://codeberg.org/forgejo/docs/raw/branch/next/docs/user/collaboration/pull-requests-and-git-flow.md',
    type: 'gitlab-md', category: 'Codeberg & Forgejo', title: 'Forgejo / Codeberg — Pull Requests & Forks' },

  // ─── Google Engineering Practices & Ecosystem Contributor Guides ───────────
  { url: 'https://raw.githubusercontent.com/google/eng-practices/master/review/developer/index.md',
    type: 'raw-md', category: 'Code Review & PR Craft', title: 'Google Eng Practices — PR Author Guide' },
  { url: 'https://raw.githubusercontent.com/google/eng-practices/master/review/developer/cl-descriptions.md',
    type: 'raw-md', category: 'Code Review & PR Craft', title: 'Google Eng Practices — Writing Clear PR Descriptions' },
  { url: 'https://raw.githubusercontent.com/google/eng-practices/master/review/developer/small-cls.md',
    type: 'raw-md', category: 'Code Review & PR Craft', title: 'Google Eng Practices — Keeping PRs Small & Focused' },
  { url: 'https://raw.githubusercontent.com/nodejs/node/main/doc/contributing/pull-requests.md',
    type: 'raw-md', category: 'Code Review & PR Craft', title: 'Node.js Contributing — Pull Request Lifecycle' },
  { url: 'https://raw.githubusercontent.com/python/devguide/main/getting-started/pull-request-lifecycle.rst',
    type: 'rst', category: 'Code Review & PR Craft', title: 'Python Devguide — Pull Request Lifecycle' },
  { url: 'https://raw.githubusercontent.com/cncf/contribute/main/README.md',
    type: 'raw-md', category: 'Code Review & PR Craft', title: 'CNCF — Contributing to Cloud Native Projects' },

  // ─── Open Source Programs (Google Summer of Code Guides) ───────────────────
  { url: 'https://raw.githubusercontent.com/google/gsocguides/master/pages/student/00-what_is_google_summer_of_code.md',
    type: 'raw-md', category: 'OSS Programs (GSoC)', title: 'GSoC Guide — What is Google Summer of Code?' },
  { url: 'https://raw.githubusercontent.com/google/gsocguides/master/pages/student/05-finding_the_right_project.md',
    type: 'raw-md', category: 'OSS Programs (GSoC)', title: 'GSoC Guide — Finding the Right Organization & Project' },
  { url: 'https://raw.githubusercontent.com/google/gsocguides/master/pages/student/06-writing_a_proposal.md',
    type: 'raw-md', category: 'OSS Programs (GSoC)', title: 'GSoC Guide — Writing a Strong Proposal' },

  // ─── Open Source Licenses, Governance & Tooling ───────────────────────────
  { url: 'https://raw.githubusercontent.com/github/choosealicense.com/gh-pages/_licenses/mit.txt',
    type: 'gitlab-md', category: 'Licenses & Governance', title: 'MIT License — Terms & Conditions' },
  { url: 'https://raw.githubusercontent.com/github/choosealicense.com/gh-pages/_licenses/apache-2.0.txt',
    type: 'gitlab-md', category: 'Licenses & Governance', title: 'Apache License 2.0 — Terms & Patent Grant' },
  { url: 'https://raw.githubusercontent.com/github/choosealicense.com/gh-pages/_licenses/gpl-3.0.txt',
    type: 'gitlab-md', category: 'Licenses & Governance', title: 'GNU GPL v3.0 — Copyleft Terms' },
  { url: 'https://raw.githubusercontent.com/ContributorCovenant/contributor_covenant/release/content/version/2/1/code_of_conduct.md',
    type: 'raw-md', category: 'Licenses & Governance', title: 'Contributor Covenant v2.1 Code of Conduct' },
  { url: 'https://raw.githubusercontent.com/pre-commit/pre-commit/main/README.md',
    type: 'raw-md', category: 'Specs & Conventions', title: 'pre-commit Hooks Framework Guide' },
];

// =============================================================================
// HTML → Markdown Utilities
// =============================================================================

// Helper to clean HTML and translate to markdown
function cleanHtmlToMarkdown(html) {
  let text = html.replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<(script|style|svg|nav|noscript)\b[^>]*>[\s\S]*?<\/\1>/gi, '')
    .replace(/<pre\b[^>]*>([\s\S]*?)<\/pre>/gi, (_, snippet) =>
      '\n\x60\x60\x60\n' + snippet.replace(/<\/?code\b[^>]*>/gi, '').trim() + '\n\x60\x60\x60\n')
    .replace(/<code\b[^>]*>([\s\S]*?)<\/code>/gi, '\x60$1\x60');

  // Replace list items <li>...</li> with - ...
  text = text.replace(/<li>([\s\S]*?)<\/li>/gi, '\n- $1');

  // Replace paragraphs <p>...</p> with linebreaks
  text = text.replace(/<p>([\s\S]*?)<\/p>/gi, '\n\n$1\n\n');

  // Remove all other HTML tags
  text = text.replace(/<[^>]+>/g, '');

  // Unescape HTML entities
  text = text.replace(/&lt;/g, '<')
             .replace(/&gt;/g, '>')
             .replace(/&amp;/g, '&')
             .replace(/&quot;/g, '"')
             .replace(/&#x27;/g, "'")
             .replace(/&#x60;/g, "`");

  // Clean up multiple empty lines
  text = text.replace(/\n\s*\n\s*\n/g, '\n\n').trim();

  return text;
}

// =============================================================================
// PARSERS — One for each site type
// =============================================================================

// Exclude the book's navigation chapters and Git's site-wide footer.
function gitArticle(html) {
  const main = html.match(/<div\b[^>]*\bid=["']main["'][^>]*>/i);
  if (!main) throw new Error('Missing Git article');
  return html.slice(main.index + main[0].length).split(/<footer\b|<div id="(?:footer|nav)"|<div class="bottom-nav"/i)[0];
}

// Git-SCM HTML Parser (for /docs/git-*)
function parseGitScmHtml(html) {
  const titleMatch = html.match(/<title>(.*?)<\/title>/i);
  const pageTitle = titleMatch ? titleMatch[1].replace(' - Git documentation', '').trim() : 'Git Command';

  const contentHtml = gitArticle(html);

  const sectionRegex = /<h2[^>]*>([\s\S]*?)<\/h2>([\s\S]*?)(?=<h2|$)/gi;
  const chunks = [];
  let match;

  while ((match = sectionRegex.exec(contentHtml)) !== null) {
    const sectionTitle = match[1].replace(/<[^>]+>/g, '').trim();
    let sectionHtml = match[2];

    let markdownText = cleanHtmlToMarkdown(sectionHtml);

    if (markdownText.trim().length > 0) {
      chunks.push({
        title: `${pageTitle} - ${sectionTitle}`,
        content: `## ${pageTitle} - ${sectionTitle}\n\n${markdownText}`
      });
    }
  }

  if (chunks.length === 0) {
    let text = cleanHtmlToMarkdown(contentHtml);
    chunks.push({
      title: pageTitle,
      content: `# ${pageTitle}\n\n${text}`
    });
  }

  return chunks;
}

// GitHub CLI HTML Parser (for cli.github.com/manual)
function parseGithubCliHtml(html) {
  const titleMatch = html.match(/<title>(.*?)<\/title>/i);
  const pageTitle = cleanHtmlToMarkdown(html.match(/<main\b[^>]*>[\s\S]*?<h[12]\b[^>]*>([\s\S]*?)<\/h[12]>/i)?.[1] || titleMatch?.[1] || 'GitHub CLI');

  const bodyMatch = html.match(/<main\b[^>]*>([\s\S]*?)(?:<\/main>|<footer\b)/i) || html.match(/<article[\s\S]*?>([\s\S]*?)<\/article>/i);
  if (!bodyMatch) throw new Error('Missing CLI article');
  const contentHtml = bodyMatch[1];

  const sectionRegex = /<(h2|h3)[^>]*>([\s\S]*?)<\/\1>([\s\S]*?)(?=<h2|<h3|$)/gi;
  const chunks = [];
  let match;

  while ((match = sectionRegex.exec(contentHtml)) !== null) {
    const sectionTitle = match[2].replace(/<[^>]+>/g, '').trim();
    let sectionHtml = match[3];

    let markdownText = cleanHtmlToMarkdown(sectionHtml);

    if (markdownText.trim().length > 0) {
      chunks.push({
        title: `${pageTitle} - ${sectionTitle}`,
        content: `## ${pageTitle} - ${sectionTitle}\n\n${markdownText}`
      });
    }
  }

  if (chunks.length === 0) {
    let text = cleanHtmlToMarkdown(contentHtml);
    chunks.push({
      title: pageTitle,
      content: `# ${pageTitle}\n\n${text}`
    });
  }

  return chunks;
}

// Open Source Guide Parser (opensource.guide) — HTML with <article> wrapper
function parseOpenSourceGuideHtml(html) {
  const titleMatch = html.match(/<title>(.*?)<\/title>/i);
  const pageTitle = titleMatch
    ? titleMatch[1].replace(/\s*\|\s*Open Source Guides/i, '').trim()
    : 'Open Source Guide';

  // Content is inside <article> → <div class="article-body">
  const articleMatch = html.match(/<article[\s\S]*?>([\s\S]*?)<\/article>/i);
  const contentHtml = articleMatch ? articleMatch[1] : html;

  // Split by h2 sections
  const sectionRegex = /<h2[^>]*id="([^"]*)"[^>]*>([\s\S]*?)<\/h2>([\s\S]*?)(?=<h2|$)/gi;
  const chunks = [];
  let match;

  while ((match = sectionRegex.exec(contentHtml)) !== null) {
    const sectionTitle = match[2].replace(/<[^>]+>/g, '').trim();
    let sectionHtml = match[3];

    let markdownText = cleanHtmlToMarkdown(sectionHtml);

    // Remove <aside class="pquote"> quote attribution noise but keep the quote text
    markdownText = markdownText.replace(/— @\w+,\s*"[^"]*"/g, '');

    if (markdownText.trim().length > 0) {
      chunks.push({
        title: `${pageTitle} - ${sectionTitle}`,
        content: `## ${pageTitle} - ${sectionTitle}\n\n${markdownText}`
      });
    }
  }

  if (chunks.length === 0) {
    let text = cleanHtmlToMarkdown(contentHtml);
    chunks.push({
      title: pageTitle,
      content: `# ${pageTitle}\n\n${text}`
    });
  }

  return chunks;
}

// Pro Git Book Parser (git-scm.com/book) — HTML with <div id="main"> wrapper
function parseGitBookHtml(html) {
  const titleMatch = html.match(/<title>(.*?)<\/title>/i);
  const pageTitle = titleMatch
    ? titleMatch[1].replace(/^Git\s*-\s*/, '').trim()
    : 'Pro Git';

  const contentHtml = gitArticle(html);

  const sectionRegex = /<(h2|h3)[^>]*>([\s\S]*?)<\/\1>([\s\S]*?)(?=<h2|<h3|<div class="sect|$)/gi;
  const chunks = [];
  let match;

  while ((match = sectionRegex.exec(contentHtml)) !== null) {
    const sectionTitle = match[2].replace(/<[^>]+>/g, '').trim();
    let sectionHtml = match[3];

    let markdownText = cleanHtmlToMarkdown(sectionHtml);

    if (markdownText.trim().length > 0) {
      chunks.push({
        title: `Pro Git: ${pageTitle} - ${sectionTitle}`,
        content: `## Pro Git: ${pageTitle} - ${sectionTitle}\n\n${markdownText}`
      });
    }
  }

  if (chunks.length === 0) {
    let text = cleanHtmlToMarkdown(contentHtml);
    chunks.push({
      title: `Pro Git: ${pageTitle}`,
      content: `# Pro Git: ${pageTitle}\n\n${text}`
    });
  }

  return chunks;
}

// =============================================================================
// Shared Markdown Chunker (for GitHub Docs Markdown API responses)
// =============================================================================
function parseMarkdownIntoChunks(markdown, pageTitle) {
  const lines = markdown.split('\n');
  const chunks = [];
  let currentHeader = pageTitle;
  let currentChunk = [];
  let delimiter = '';

  for (const line of lines) {
    const fence = line.match(/^ {0,3}(\x60{3,}|~{3,})/);
    if (fence) {
      if (!delimiter) delimiter = fence[1];
      else if (line.trim() === delimiter) delimiter = '';
    }
    if (!delimiter && /^#{2,3} /.test(line)) {
      if (currentChunk.length > 0) {
        const text = currentChunk.join('\n').trim();
        if (text.length > 0) {
          chunks.push({
            title: `${pageTitle} - ${currentHeader}`,
            content: text
          });
        }
      }
      currentHeader = line.replace(/^#+\s+/, '').trim();
      currentChunk = [line];
    } else {
      currentChunk.push(line);
    }
  }

  // Push the last chunk
  if (currentChunk.length > 0) {
    const text = currentChunk.join('\n').trim();
    if (text.length > 0) {
      chunks.push({
        title: `${pageTitle} - ${currentHeader}`,
        content: text
      });
    }
  }

  // If no sections were found, treat the whole page as one chunk
  if (chunks.length === 0) {
    chunks.push({
      title: pageTitle,
      content: markdown.trim()
    });
  }

  return chunks;
}

// =============================================================================
function cleanMarkdownFrontmatter(markdown) {
  let cleaned = markdown.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, '');
  // Strip GitLab-specific inline metadata / alert markers while keeping readable content
  cleaned = cleaned
    .replace(/^(?:stage|group|info|description):.*$/gm, '')
    .replace(/^(?:DETAILS|FLAG|WARNING|NOTE|CAUTION):.*$/gm, '')
    .replace(/\{\{<[\s\S]*?>\}\}/g, '')
    .replace(/\{\{%[\s\S]*?%\}\}/g, '');
  return cleaned.trim();
}

// =============================================================================
// Main Scrape & Index Pipeline
// =============================================================================
// Extract the article body, excluding comments, recommended posts, sidebars
// and scripts. Both publishers nest other divs inside the body.
function parseArticle(html, url) {
  const site = new URL(url).hostname;
  const marker = site === 'github.blog' ? 'markdown-body' : 'field--name-body';
  const opening = html.match(new RegExp('<div[^>]*class="[^"]*\\b' + marker + '\\b[^"]*"[^>]*>', 'i'));
  const title = cleanHtmlToMarkdown(html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1] || '');
  const author = html.match(/<meta name="author" content="([^"]+)"/i)?.[1];
  if (!opening || !title) throw new Error('Article layout changed');
  const body = html.slice(opening.index + opening[0].length);
  let depth = 1;
  for (const tag of body.matchAll(/<\/?div\b[^>]*>/gi)) {
    depth += tag[0][1] === '/' ? -1 : 1;
    if (depth) continue;
    const markdown = cleanHtmlToMarkdown(body.slice(0, tag.index)
      .replace(/<(h[23])\b[^>]*>([\s\S]*?)<\/\1>/gi, '\n\n## $2\n\n'));
    return parseMarkdownIntoChunks(markdown, [title, author, site].filter(Boolean).join(' — '));
  }
  throw new Error('Incomplete article');
}

export function parseSource(target, body) {
  switch (target.type) {
    case 'manual': {
      const content = target.url.startsWith('https://go.dev/')
        ? body.match(/<article\b[^>]*>([\s\S]*?)<\/article>/i)
        : body.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i);
      if (!content) throw new Error('Missing manual body');
      const markdown = cleanHtmlToMarkdown(content[1].replace(/<\/pre\s+>/gi, '</pre>')
        .replace(/<(h[23])\b[^>]*>([\s\S]*?)<\/\1>/gi, '\n\n## $2\n\n'));
      return parseMarkdownIntoChunks(markdown, body.match(/<title>([^<]+)<\/title>/i)?.[1] || target.url);
    }
    case 'article': return parseArticle(body, target.url);
    case 'git-scm': return parseGitScmHtml(body);
    case 'gh-cli': return parseGithubCliHtml(body);
    case 'opensource-guide': return parseOpenSourceGuideHtml(body);
    case 'git-book': return parseGitBookHtml(body);
    case 'rst':
      // Python's developer guide uses underlined reStructuredText headings.
      body = body.replace(/\r\n/g, '\n')
        .replace(/^\.{2} _[^:\n]+:\s*$/gm, '')
        .replace(/^={3,}\n(?=[^\n]+\n={3,}$)/gm, '')
        .replace(/^([^\s\n][^\n]*)\n(?:={3,}|-{3,}|\x7e{3,})\s*$/gm, '## $1\n');
      break;
    case 'gitlab-md':
      body = cleanMarkdownFrontmatter(body);
      break;
    case 'raw-md':
      if (!target.title && body.startsWith('---')) {
        const title = body.match(/^title: (.+)$/m)?.[1];
        if (title) target = { ...target, title };
      }
      body = body.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, '').replace(/<!--[\s\S]*?-->/g, '');
      break;
    case 'github-docs': break;
    default: throw new Error('Unsupported documentation format');
  }
  const title = target.title || body.match(/^#\s+(.+)$/m)?.[1].trim()
    || new URL(target.url).pathname.split('/').pop().replace(/-/g, ' ') || 'Documentation';
  return parseMarkdownIntoChunks(body, title);
}

export function buildExternalDocument(target, body) {
  const parts = parseSource(target, body).flatMap(chunk => splitText(chunk.content).map(content => ({
    title: chunk.title?.trim() || target.url, content,
  })));
  if (parts.reduce((sum, part) => sum + part.content.length, 0) < 100) {
    throw new Error('Insufficient article text');
  }
  return documentRecord(target.url, target.url, parts);
}

// Always construct the final document before comparing digests. Preserve the
// reviewed versions even when upstream reuses a heading for different content.
export function withProtectedSections(doc, pins) {
  const kept = pins.filter(pin => pin.source === doc.source)
    .sort((a, b) => a.position_index - b.position_index);
  if (!kept.length) return doc;
  const seen = new Set(doc.chunks.map(c => c.content));
  const chunks = [...doc.chunks];
  for (const { title, content } of kept) {
    if (seen.has(content)) continue;
    chunks.push({ title, content });
    seen.add(content);
  }
  return documentRecord(doc.source, doc.path, chunks);
}

async function scrapeAndIndex() {
  // Never silently turn a preview flag or typo into a production sync.
  const args = process.argv.slice(2);
  if (args.includes('--dry-run')) {
    if (args.some(arg => !['--dry-run', '--new', '--json'].includes(arg))) {
      throw new Error('Use npm run check:external-docs for filtered previews');
    }
    await import('./kb/check-external.mjs');
    return;
  }
  if (args.some(a => a !== '--new' && !/^--category=\S/.test(a))) {
    throw new Error('Expected --new, --category=<name> or --dry-run');
  }
  const categoryArg = process.argv.find((a) => a.startsWith('--category='));
  const categoryFilter = categoryArg ? categoryArg.slice(11).trim().toLowerCase() : '';
  const activeTargets = (args.includes('--new') ? externalGuides : TARGETS)
    .filter(t => t.category.toLowerCase().includes(categoryFilter));
  if (!activeTargets.length) throw new Error('No matching external documents');
  const { connectIndex, readInventory, publish } = await import('./kb/store.mjs');

  console.log('=== Starting Web Documentation Scraper ===');
  console.log(`Total targets: ${activeTargets.length} pages across ${[...new Set(activeTargets.map(t => t.category))].length} categories\n`);

  // Group targets by category for logging
  const categories = [...new Set(activeTargets.map(t => t.category))];
  for (const cat of categories) {
    const count = activeTargets.filter(t => t.category === cat).length;
    console.log(`  📂 ${cat}: ${count} pages`);
  }
  console.log('');

  const { client, key } = connectIndex();
  const previous = new Map((await readInventory(client)).map(row => [row.source, row]));
  const { data: pins, error } = await client.rpc('kb_external_pins');
  if (error || !Array.isArray(pins)) {
    throw new Error('Cannot verify protected sections. Check the external KB preservation migration.');
  }
  const { fatal, summary } = await refreshSources(activeTargets, {
    previous, pins,
    async save(doc, old) {
      const [prepared] = await prepareDocuments([doc], key);
      await publish(client, 'replace_external_kb', {
        p_document: { ...prepared, expected_digest: old?.digest ?? null, expected_count: old?.chunk_count ?? 0 },
      });
    },
  });
  console.log(summary);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary + '\n');
  if (fatal) process.exitCode = 1;
}

export async function refreshSources(targets, {
  previous, pins, save, request = fetch, pause = delay, now = Date.now, log = console,
}) {
  const counts = { updated: 0, unchanged: 0, missing: 0, failed: 0, temporary: 0, recovered: 0, chunks: 0 };
  const pending = [];
  const cooldowns = new Map();

  async function refresh(target, retry) {
    const host = new URL(target.url).hostname;
    let body;
    try {
      const until = cooldowns.get(host) || 0;
      const wait = until - now();
      if (wait > 0) {
        // Defer the rest of a throttled host, without blocking unrelated hosts.
        // Never retry earlier than requested or sleep indefinitely on a bad header.
        if (!retry || wait > 120000) throw new TemporarySourceError('Provider cooldown', until);
        await pause(wait);
      }
      body = await fetchSource(target, request, pause, { retry, now });
    } catch (error) {
      if (error instanceof TemporarySourceError) {
        if (error.retryAt) cooldowns.set(host, error.retryAt);
        if (!retry) {
          pending.push(target);
          log.log(`Deferred ${target.url} (${error.message})`);
          return;
        }
        counts.temporary++;
        counts.failed++;
        log.warn(`::warning::Temporary source failure for ${target.url} (${error.message}). Previous index preserved.`);
        return;
      }
      if (error instanceof MissingDocument) {
        counts.missing++;
        log.warn('::warning::Missing documentation (' + error.message + '), previous index preserved for ' + target.url);
        return;
      }
      throw new Error(`Cannot fetch ${target.url}: ${error.message}`, { cause: error });
    }

    // Never retry a write or mistake parser, pin, embedding or database errors
    // for a transient outage of a public documentation provider.
    try {
      const doc = withProtectedSections(buildExternalDocument(target, body), pins);
      const old = previous.get(target.url);
      if (old?.digest === doc.digest && old.chunk_count === doc.chunks.length) {
        counts.unchanged++;
        log.log('  Unchanged. Skipping.');
      } else {
        await save(doc, old);
        counts.updated++;
        counts.chunks += doc.chunks.length;
      }
      if (retry) counts.recovered++;
    } catch (error) {
      throw new Error(`Failed to index ${target.url}: ${error.message}`, { cause: error });
    }
  }

  async function runPass(batch, retry) {
    for (const [idx, target] of batch.entries()) {
      if (idx) await pause(1500);
      log.log(`[${idx + 1}/${batch.length}] [${target.category}] Fetching: ${target.url}...`);
      await refresh(target, retry);
    }
  }

  await runPass(targets, false);
  if (pending.length) {
    log.log(`Retrying ${pending.length} deferred sources after 60 seconds.`);
    await pause(60000);
    await runPass(pending, true);
  }
  return { counts, ...summarizeRun(counts) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  scrapeAndIndex().catch(err => {
    console.error('Fatal execution error:', err.message);
    process.exitCode = 1;
  });
}
