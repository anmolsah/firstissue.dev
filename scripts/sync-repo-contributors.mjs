/**
 * Automatically syncs contributors who merged Pull Requests into
 * anmolsah/firstissue.dev onto the Contribution Tree (src/data/contributors.json).
 *
 * - Preserves all existing entries & custom Contribution Book messages.
 * - Uses GitHub REST API when online (or GITHUB_TOKEN is set), and falls back
 *   to local `git log --merges` when offline so it works anywhere.
 */

import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const CONTRIBUTORS_FILE = path.join(ROOT, "src", "data", "contributors.json");
const REPO = process.env.GITHUB_REPOSITORY || "anmolsah/firstissue.dev";
const TOKEN = process.env.GITHUB_TOKEN || process.env.GH_TOKEN || "";

// Known username renames / aliases so renamed GitHub accounts aren't duplicated
const USERNAME_ALIASES = new Map([
  ["python-mxnt", "vqol"],
]);

function isBot(login = "") {
  const lower = login.toLowerCase();
  return (
    lower.endsWith("[bot]") ||
    lower === "dependabot" ||
    lower === "github-actions" ||
    lower === "copilot"
  );
}

function chooseBranch(title = "", prCount = 1) {
  if (prCount >= 2) return "left";
  const lower = title.toLowerCase();
  if (lower.startsWith("docs") || lower.includes("readme") || lower.includes("guide") || lower.includes("directory") || lower.includes("community")) {
    return "right";
  }
  if (lower.startsWith("feat") || lower.startsWith("fix") || lower.startsWith("refactor")) {
    return "left";
  }
  return "center";
}

async function fetchGitHubJson(url) {
  const res = await fetch(url, {
    headers: {
      Accept: "application/vnd.github+json",
      "User-Agent": "firstissue-contributor-sync",
      ...(TOKEN ? { Authorization: `Bearer ${TOKEN}` } : {}),
    },
  });
  if (!res.ok) throw new Error(`GitHub API ${res.status} for ${url}`);
  return res.json();
}

async function discoverFromGitHubApi() {
  const byUser = new Map();

  for (let page = 1; page <= 5; page++) {
    const prs = await fetchGitHubJson(
      `https://api.github.com/repos/${REPO}/pulls?state=closed&sort=created&direction=asc&per_page=100&page=${page}`
    );
    if (!Array.isArray(prs) || prs.length === 0) break;

    for (const pr of prs) {
      if (!pr.merged_at || !pr.user?.login) continue;
      const rawLogin = pr.user.login;
      if (isBot(rawLogin)) continue;

      const canonical = USERNAME_ALIASES.get(rawLogin.toLowerCase()) || rawLogin;
      const key = canonical.toLowerCase();

      // Skip PRs that ONLY edited contributors.json if user is already added,
      // though existing-set check handles deduplication cleanly anyway.
      const existing = byUser.get(key) || {
        github: canonical,
        name: null,
        avatar: `https://github.com/${canonical}.png?size=150`,
        joinedAt: pr.merged_at.slice(0, 10),
        prs: [],
      };
      existing.prs.push({
        number: pr.number,
        title: pr.title,
        mergedAt: pr.merged_at.slice(0, 10),
      });
      byUser.set(key, existing);
    }

    if (prs.length < 100) break;
  }

  return Array.from(byUser.values());
}

function discoverFromLocalGit() {
  const out = execFileSync(
    "git",
    ["log", "--merges", "--reverse", "--pretty=format:%H|%ad|%s", "--date=short"],
    { cwd: ROOT, encoding: "utf8" }
  );

  const byUser = new Map();
  const lines = out.split(/\r?\n/).filter(Boolean);

  for (const line of lines) {
    const [mergeSha, mergeDate, subject] = line.split("|");
    const m = subject?.match(/^Merge pull request #(\d+) from ([^/]+)\//);
    if (!m) continue;

    const prNumber = Number(m[1]);
    const rawLogin = m[2];
    if (isBot(rawLogin)) continue;

    const canonical = USERNAME_ALIASES.get(rawLogin.toLowerCase()) || rawLogin;
    const key = canonical.toLowerCase();

    // Inspect the PR branch tip commit (`mergeSha^2`) for author name, commit title, and diff stat
    let authorName = canonical;
    let commitSubject = `Contributed in PR #${prNumber}`;
    let additions = 0;
    let deletions = 0;

    try {
      const meta = execFileSync(
        "git",
        ["log", `${mergeSha}^1..${mergeSha}^2`, "--no-merges", "-n", "1", "--format=%an|%s"],
        { cwd: ROOT, encoding: "utf8" }
      ).trim();
      const [an, cs] = meta.split("|");
      if (an) authorName = an;
      if (cs) commitSubject = cs;

      const diffStat = execFileSync(
        "git",
        ["diff", "--shortstat", `${mergeSha}^1`, `${mergeSha}^2`],
        { cwd: ROOT, encoding: "utf8" }
      ).trim();
      const addMatch = diffStat.match(/(\d+)\s+insertion/);
      const delMatch = diffStat.match(/(\d+)\s+deletion/);
      if (addMatch) additions = Number(addMatch[1]);
      if (delMatch) deletions = Number(delMatch[1]);
    } catch {
      // Ignore if shallow clone
    }

    const existing = byUser.get(key) || {
      github: canonical,
      name: authorName,
      avatar: `https://github.com/${canonical}.png?size=150`,
      joinedAt: mergeDate,
      additions: 0,
      deletions: 0,
      prs: [],
    };
    existing.additions += additions;
    existing.deletions += deletions;
    existing.prs.push({
      number: prNumber,
      title: commitSubject,
      mergedAt: mergeDate,
    });
    byUser.set(key, existing);
  }

  return Array.from(byUser.values());
}

async function enrichMissingDetailsFromGitHub(candidate) {
  let name = candidate.name || candidate.github;
  let additions = candidate.additions || 0;
  let deletions = candidate.deletions || 0;

  try {
    const userProfile = await fetchGitHubJson(
      `https://api.github.com/users/${encodeURIComponent(candidate.github)}`
    );
    if (userProfile?.name) name = userProfile.name;
  } catch {
    // Keep fallback name
  }

  if (additions === 0 && deletions === 0 && candidate.prs.length > 0) {
    try {
      for (const pr of candidate.prs.slice(0, 3)) {
        const prDetail = await fetchGitHubJson(
          `https://api.github.com/repos/${REPO}/pulls/${pr.number}`
        );
        additions += Number(prDetail?.additions || 0);
        deletions += Number(prDetail?.deletions || 0);
      }
    } catch {
      // Keep fallback diff
    }
  }

  return { name, additions, deletions };
}

async function main() {
  const rawJson = fs.readFileSync(CONTRIBUTORS_FILE, "utf8");
  const currentList = JSON.parse(rawJson);
  if (!Array.isArray(currentList)) {
    throw new Error("src/data/contributors.json must be an array");
  }

  const existingUsers = new Set(
    currentList.map((c) => String(c.github || "").trim().toLowerCase()).filter(Boolean)
  );
  const usedIds = new Set(currentList.map((c) => String(c.id)));

  let discovered = [];
  let usedApi = false;
  try {
    discovered = await discoverFromGitHubApi();
    usedApi = true;
    console.log(`[sync-contributors] Fetched ${discovered.length} merged PR authors from GitHub API`);
  } catch (err) {
    console.log(`[sync-contributors] GitHub API unavailable (${err.message}); falling back to local git log`);
    discovered = discoverFromLocalGit();
    console.log(`[sync-contributors] Found ${discovered.length} merged PR authors in local git history`);
  }

  let nextNumericId = 19;
  const getNextId = () => {
    while (usedIds.has(String(nextNumericId))) {
      nextNumericId += 1;
    }
    const str = String(nextNumericId);
    usedIds.add(str);
    nextNumericId += 1;
    return str;
  };

  const added = [];

  for (const candidate of discovered) {
    const key = candidate.github.toLowerCase();
    if (existingUsers.has(key)) continue;

    let name = candidate.name || candidate.github;
    let additions = candidate.additions || 0;
    let deletions = candidate.deletions || 0;

    if (usedApi) {
      const enriched = await enrichMissingDetailsFromGitHub(candidate);
      name = enriched.name;
      additions = enriched.additions;
      deletions = enriched.deletions;
    }

    const firstPr = candidate.prs[0];
    const message =
      candidate.prs.length === 1
        ? `PR #${firstPr.number}: ${firstPr.title}`
        : `PRs ${candidate.prs.map((p) => `#${p.number}`).join(" & ")}: ${firstPr.title}`;

    const entry = {
      id: getNextId(),
      name,
      github: candidate.github,
      avatar: candidate.avatar,
      role: "Contributor",
      message,
      ...(additions > 0 || deletions > 0
        ? { diff: `+${additions.toLocaleString()} / -${deletions.toLocaleString()} lines` }
        : {}),
      joinedAt: candidate.joinedAt,
      branch: chooseBranch(firstPr?.title, candidate.prs.length),
    };

    currentList.push(entry);
    existingUsers.add(key);
    added.push(entry);
  }

  if (added.length === 0) {
    console.log("[sync-contributors] All repo PR contributors are already on the Contribution Tree.");
    return;
  }

  const formatted = JSON.stringify(currentList, null, 2) + "\n";
  // Sanity-parse before writing so contributors.json can never be corrupted
  JSON.parse(formatted);
  fs.writeFileSync(CONTRIBUTORS_FILE, formatted, "utf8");

  console.log(
    `[sync-contributors] Added ${added.length} contributor(s): ${added
      .map((a) => `@${a.github}`)
      .join(", ")}`
  );
}

main().catch((err) => {
  console.error("[sync-contributors] Fatal error:", err);
  process.exit(1);
});
