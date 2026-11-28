/**
 * Creates 10 beginner-friendly documentation issues on GitHub
 * labeled: `documentation`, `beginner friendly`, `good first issue`.
 *
 * Usage:
 *   GITHUB_TOKEN=ghp_xxx node scripts/create-doc-issues.mjs
 *   # or add GITHUB_TOKEN to .env and run:
 *   npm run create:doc-issues
 */

import fs from "node:fs";
import path from "node:path";
import process from "node:process";

function loadEnv() {
  try {
    const envPath = path.join(process.cwd(), ".env");
    if (!fs.existsSync(envPath)) return;
    const raw = fs.readFileSync(envPath, "utf-8");
    for (const line of raw.split("\n")) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#") || !trimmed.includes("=")) continue;
      const idx = trimmed.indexOf("=");
      const key = trimmed.slice(0, idx).trim();
      let val = trimmed.slice(idx + 1).trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      if (key && !process.env[key]) process.env[key] = val;
    }
  } catch {
    // ignore
  }
}

loadEnv();

const OWNER = process.env.GITHUB_REPO_OWNER || "anmolsah";
const REPO = process.env.GITHUB_REPO_NAME || "firstissue.dev";
const TOKEN = process.env.GITHUB_TOKEN || process.env.GH_TOKEN || "";

if (!TOKEN) {
  console.error(
    "Error: GITHUB_TOKEN is required (with `repo` or `public_repo` scope).\n" +
      "Run: GITHUB_TOKEN=<your_token> node scripts/create-doc-issues.mjs"
  );
  process.exit(1);
}

const HEADERS = {
  Authorization: `Bearer ${TOKEN}`,
  Accept: "application/vnd.github+json",
  "Content-Type": "application/json",
  "User-Agent": "FirstIssue.dev-Doc-Issues-Seeder",
};

const LABELS = [
  { name: "documentation", color: "0075ca", description: "Improvements or additions to documentation" },
  { name: "beginner friendly", color: "7057ff", description: "Great for first-time open-source contributors" },
  { name: "good first issue", color: "34d399", description: "Good for newcomers" },
];

const DOC_ISSUES = [
  {
    title: "Docs: Add a GitLab Merge Requests & `glab` CLI beginner guide",
    file: "firstissue-doc/contribution-guide/gitlab-merge-requests.md",
    summary:
      "Add a beginner-friendly guide explaining how contributing on GitLab differs from GitHub (Forks, Merge Requests, `glab` CLI, push options like `git push -o merge_request.create`, and `.gitlab-ci.yml`).",
  },
  {
    title: "Docs: Add a `git bisect` debugging guide for finding bug-introducing commits",
    file: "firstissue-doc/advanced-git-workflows/git-bisect-debugging.md",
    summary:
      "Write a step-by-step guide teaching newcomers how to use `git bisect start`, `git bisect good`, `git bisect bad`, and `git bisect reset` with a concrete example.",
  },
  {
    title: "Docs: Add a GPG & SSH commit signing setup guide",
    file: "firstissue-doc/git-commands/commit-signing-gpg-ssh.md",
    summary:
      "Create a clear walkthrough for enabling Verified commits on GitHub using SSH signing keys (`gpg.format ssh`) and GPG keys across macOS, Linux, and Windows.",
  },
  {
    title: "Docs: Add a guide to Outreachy, LFX Mentorship, and MLH Fellowship",
    file: "firstissue-doc/open-source-programs/mentorships-and-fellowships.md",
    summary:
      "Complement the existing GSoC and Hacktoberfest guides with timelines, eligibility, and application tips for LFX Mentorship, Outreachy, and MLH Fellowship.",
  },
  {
    title: "Docs: Add a guide on writing high-signal bug reports & feature requests",
    file: "firstissue-doc/contribution-guide/writing-bug-reports.md",
    summary:
      "Help first-time contributors open actionable GitHub issues (minimal reproduction steps, environment details, expected vs. actual behavior, and avoiding duplicate issues).",
  },
  {
    title: "Docs: Add a Semantic Versioning (SemVer) & Keep a Changelog guide",
    file: "firstissue-doc/best-practices/semver-and-changelogs.md",
    summary:
      "Explain `MAJOR.MINOR.PATCH`, breaking changes, prerelease tags, and how maintainers structure `CHANGELOG.md` entries alongside Conventional Commits.",
  },
  {
    title: "Docs: Add a Docker & DevContainers local setup guide for contributors",
    file: "firstissue-doc/troubleshooting/docker-and-devcontainers.md",
    summary:
      "Document how contributors can spin up complex open-source repositories locally using Docker Compose, VS Code DevContainers, and GitHub Codespaces.",
  },
  {
    title: "Docs: Add a Codeberg & Forgejo open-source contribution guide",
    file: "firstissue-doc/contribution-guide/codeberg-and-forgejo.md",
    summary:
      "Introduce contributors to independent Git forges (Codeberg / Forgejo), how PR workflows compare to GitHub, and how to configure SSH remotes.",
  },
  {
    title: "Docs: Expand Windows & WSL2 Git setup troubleshooting tips",
    file: "firstissue-doc/git-commands/setup-configuration.md",
    summary:
      "Improve the existing `setup-configuration.md` guide with a dedicated Windows/WSL2 section covering `core.autocrlf`, credential manager setup, and line-ending pitfalls.",
  },
  {
    title: "Docs: Add a Pre-PR Self-Review Checklist guide for first-time contributors",
    file: "firstissue-doc/best-practices/pre-pr-checklist.md",
    summary:
      "Create a concise checklist contributors can run before opening a PR (running linters/tests, checking `git diff`, keeping PRs scoped, linking issues with `Closes #123`, and adding screenshots for UI changes).",
  },
];

async function ensureLabels() {
  for (const label of LABELS) {
    const res = await fetch(`https://api.github.com/repos/${OWNER}/${REPO}/labels`, {
      method: "POST",
      headers: HEADERS,
      body: JSON.stringify(label),
    });
    if (res.status === 201) {
      console.log(`Created label: ${label.name}`);
    } else if (res.status === 422) {
      console.log(`Label already exists: ${label.name}`);
    } else {
      console.warn(`Could not ensure label "${label.name}": HTTP ${res.status}`);
    }
  }
}

async function fetchExistingTitles() {
  const res = await fetch(
    `https://api.github.com/repos/${OWNER}/${REPO}/issues?state=all&per_page=100`,
    { headers: HEADERS }
  );
  if (!res.ok) return new Set();
  const items = await res.json();
  return new Set(items.map((i) => String(i.title || "").trim().toLowerCase()));
}

function buildIssueBody(item) {
  return `### Overview
${item.summary}

### Target File
\`${item.file}\`

### How to Contribute
1. Read the [FirstIssue Docs Contribution Guide](https://github.com/${OWNER}/${REPO}/blob/main/firstissue-doc/README.md).
2. Copy [\`firstissue-doc/_template.md\`](https://github.com/${OWNER}/${REPO}/blob/main/firstissue-doc/_template.md) (or edit the target file if it already exists).
3. Preview your changes locally with \`npm run dev\` and validate Markdown parsing with:
   \`\`\`bash
   node --test src/utils/__tests__/docMarkdownParser.test.js
   \`\`\`
4. Open a Pull Request referencing this issue (e.g., \`Closes #<issue-number>\`).

### Acceptance Criteria
- [ ] Valid YAML frontmatter (\`title\`, \`description\`, \`readTime\`, \`updated\`, \`difficulty\`, \`order\`)
- [ ] Clear, beginner-friendly explanations with practical commands or examples
- [ ] Includes at least one callout (\`> [!INFO]\`, \`> [!TIP]\`, or \`> [!WARNING]\`)
- [ ] Passes \`docMarkdownParser.test.js\` with zero errors
`;
}

async function main() {
  console.log(`Seeding ${DOC_ISSUES.length} documentation issues in ${OWNER}/${REPO}...`);
  await ensureLabels();
  const existingTitles = await fetchExistingTitles();

  let created = 0;
  for (const item of DOC_ISSUES) {
    if (existingTitles.has(item.title.toLowerCase())) {
      console.log(`[SKIP] Already exists: ${item.title}`);
      continue;
    }

    const res = await fetch(`https://api.github.com/repos/${OWNER}/${REPO}/issues`, {
      method: "POST",
      headers: HEADERS,
      body: JSON.stringify({
        title: item.title,
        body: buildIssueBody(item),
        labels: ["documentation", "beginner friendly", "good first issue"],
      }),
    });

    if (res.ok) {
      const json = await res.json();
      console.log(`[CREATED] #${json.number}: ${json.title} (${json.html_url})`);
      created++;
    } else {
      const err = await res.text();
      console.error(`[FAILED] ${item.title}: HTTP ${res.status} - ${err}`);
    }

    await new Promise((r) => setTimeout(r, 350));
  }

  console.log(`\nDone! Created ${created} new documentation issue(s).`);
}

main().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
