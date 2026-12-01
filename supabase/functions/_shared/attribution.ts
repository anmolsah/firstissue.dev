// Shared attribution helper for github-sync and verify-contribution.
// Cross-matches a user's GitHub issue/PR activity against prior clicks
// (issue_click_events) and bookmarks made on FirstIssue.dev.

export interface DiscoverySignal {
  issue_url: string;
  repo: string;
  created_at: string;
  via: "click" | "bookmark";
  source?: string | null;
}

export interface AttributionResult {
  discovered_on_firstissue: boolean;
  attributed_via: string | null;
  discovered_at: string | null;
}

const REPO_WINDOW_MS = 60 * 24 * 60 * 60 * 1000; // 60 days

export function normalizeGitHubUrl(url?: string | null): string {
  if (!url) return "";
  try {
    const parsed = new URL(url.trim());
    return `${parsed.origin}${parsed.pathname}`.replace(/\/+$/, "").toLowerCase();
  } catch {
    return url.trim().split("?")[0].replace(/\/+$/, "").toLowerCase();
  }
}

export function normalizeRepoSlug(repo?: string | null): string {
  if (!repo) return "";
  const cleaned = repo
    .trim()
    .replace(/^https?:\/\/github\.com\//i, "")
    .replace(/\.git$/i, "")
    .replace(/^\/+|\/+$/g, "");
  const parts = cleaned.split("/");
  if (parts.length >= 2) {
    return `${parts[0]}/${parts[1]}`.toLowerCase();
  }
  return cleaned.toLowerCase();
}

/**
 * Extracts referenced issue numbers from a PR title/body (e.g. "Fixes #123", "issues/456").
 */
export function extractReferencedIssueNumbers(title?: string | null, body?: string | null): number[] {
  const text = `${title || ""}\n${body || ""}`;
  const found = new Set<number>();
  const regex = /(?:#|issues\/)(\d+)/gi;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    const num = parseInt(match[1], 10);
    if (Number.isFinite(num) && num > 0) found.add(num);
  }
  return Array.from(found);
}

/**
 * Loads a user's FirstIssue.dev discovery signals (issue_click_events + bookmarks).
 * Tolerates missing tables/columns gracefully.
 */
export async function loadUserDiscoverySignals(
  supabaseClient: any,
  userId: string
): Promise<DiscoverySignal[]> {
  const [clicksRes, bookmarksRes] = await Promise.allSettled([
    supabaseClient
      .from("issue_click_events")
      .select("issue_url, repo, source, created_at")
      .eq("user_id", userId)
      .order("created_at", { ascending: true })
      .limit(1000),
    supabaseClient
      .from("bookmarks")
      .select("issue_url, repo_name, created_at")
      .eq("user_id", userId)
      .order("created_at", { ascending: true })
      .limit(1000),
  ]);

  const signals: DiscoverySignal[] = [];

  if (clicksRes.status === "fulfilled" && !clicksRes.value.error) {
    for (const row of clicksRes.value.data || []) {
      if (!row?.created_at) continue;
      signals.push({
        issue_url: normalizeGitHubUrl(row.issue_url),
        repo: normalizeRepoSlug(row.repo || row.issue_url),
        created_at: row.created_at,
        via: "click",
        source: row.source || null,
      });
    }
  }

  if (bookmarksRes.status === "fulfilled" && !bookmarksRes.value.error) {
    for (const row of bookmarksRes.value.data || []) {
      if (!row?.created_at) continue;
      signals.push({
        issue_url: normalizeGitHubUrl(row.issue_url),
        repo: normalizeRepoSlug(row.repo_name || row.issue_url),
        created_at: row.created_at,
        via: "bookmark",
      });
    }
  }

  // Earliest signal first so attribution records the original discovery timestamp
  signals.sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
  return signals;
}

/**
 * Determines whether an issue or PR was discovered on FirstIssue.dev prior to
 * the GitHub activity timestamp.
 */
export function resolveFirstIssueAttribution({
  signals,
  repoSlug,
  issueUrls = [],
  activityAt,
}: {
  signals: DiscoverySignal[];
  repoSlug: string;
  issueUrls?: string[];
  activityAt?: string | null;
}): AttributionResult {
  if (!signals.length) {
    return { discovered_on_firstissue: false, attributed_via: null, discovered_at: null };
  }

  const targetRepo = normalizeRepoSlug(repoSlug);
  const targetUrls = new Set(issueUrls.map(normalizeGitHubUrl).filter(Boolean));
  const activityMs = activityAt ? new Date(activityAt).getTime() : null;

  // 1. Exact issue URL match (any prior click or bookmark before the PR/assignment)
  if (targetUrls.size > 0) {
    for (const sig of signals) {
      if (!sig.issue_url || !targetUrls.has(sig.issue_url)) continue;
      const sigMs = new Date(sig.created_at).getTime();
      if (activityMs !== null && Number.isFinite(activityMs) && sigMs > activityMs) continue;
      const attributedVia =
        sig.via === "click" && sig.source === "smart_match"
          ? "smart_match_click"
          : sig.via;
      return {
        discovered_on_firstissue: true,
        attributed_via: attributedVia,
        discovered_at: sig.created_at,
      };
    }
  }

  // 2. Same-repo fallback within 60 days prior to the PR/assignment
  if (targetRepo) {
    for (const sig of signals) {
      if (sig.repo !== targetRepo) continue;
      const sigMs = new Date(sig.created_at).getTime();
      if (activityMs !== null && Number.isFinite(activityMs)) {
        const diff = activityMs - sigMs;
        if (diff < 0 || diff > REPO_WINDOW_MS) continue;
      }
      const attributedVia =
        sig.via === "bookmark"
          ? "repo_bookmark"
          : sig.source === "smart_match"
            ? "smart_match_repo_click"
            : "repo_click";
      return {
        discovered_on_firstissue: true,
        attributed_via: attributedVia,
        discovered_at: sig.created_at,
      };
    }
  }

  return { discovered_on_firstissue: false, attributed_via: null, discovered_at: null };
}

export function isMissingColumnError(err: any): boolean {
  const code = String(err?.code || "");
  const msg = String(err?.message || "").toLowerCase();
  return (
    code === "42703" ||
    code === "PGRST204" ||
    msg.includes("discovered_on_firstissue") ||
    msg.includes("attributed_via") ||
    msg.includes("discovered_at")
  );
}
