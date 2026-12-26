// Shared helper to fetch open beginner-friendly GitHub issues for a repository
// and upsert them into public.indexed_issues.

const GITHUB_API_BASE = "https://api.github.com";

const EXCLUDED_NOISE_LABELS = new Set([
  "wontfix",
  "won't fix",
  "duplicate",
  "invalid",
  "stale",
  "spam",
  "blocked",
  "on hold",
  "not planned",
  "cannot reproduce",
  "question",
  "discussion",
]);

const BEGINNER_LABELS = [
  "good first issue",
  "help wanted",
  "beginner",
  "beginner-friendly",
  "first-timers-only",
  "easy",
  "starter",
  "up-for-grabs",
  "documentation",
  "docs",
];

const COMMUNITY_EXTENDED_LABELS = [
  ...BEGINNER_LABELS,
  "bug",
  "enhancement",
];

export interface IndexRepoParams {
  adminClient: any;
  repoFullName: string;
  sourceType: "community" | "trusted" | "startup";
  sourcePlatform?: string;
  language?: string | null;
  repoStars?: number | null;
  repoPushedAt?: string | null;
  ghHeaders: Record<string, string>;
  maxIssues?: number;
}

async function searchGitHubRepoIssues(
  query: string,
  perPage: number,
  ghHeaders: Record<string, string>
): Promise<{ items: any[]; complete?: boolean; error?: string }> {
  const url = `${GITHUB_API_BASE}/search/issues?q=${encodeURIComponent(
    query
  )}&sort=updated&order=desc&per_page=${Math.min(50, Math.max(1, perPage))}`;

  const res = await fetch(url, { headers: ghHeaders });
  if (!res.ok) {
    const txt = await res.text().catch(() => "");
    return {
      items: [],
      error: `GitHub search failed (${res.status}): ${txt.slice(0, 120)}`,
    };
  }
  const data = await res.json();
  if (data?.incomplete_results || !Array.isArray(data?.items) ||
      !Number.isInteger(data.total_count) || data.items.some((item: any) => !Number.isInteger(item?.number))) {
    return { items: [], error: "Incomplete GitHub search response" };
  }
  return { items: data.items, complete: data.items.length === data.total_count };
}

function isCleanOpenIssue(item: any): boolean {
  if (!item || item.pull_request || item.locked) return false;
  if (item.assignee || (Array.isArray(item.assignees) && item.assignees.length > 0)) {
    return false;
  }
  const lowerLabels = Array.isArray(item.labels)
    ? item.labels.map((l: any) =>
        String(typeof l === "string" ? l : l?.name || "").toLowerCase()
      )
    : [];
  if (lowerLabels.some((name: string) => EXCLUDED_NOISE_LABELS.has(name))) {
    return false;
  }
  return true;
}

export async function indexRepoBeginnerIssues({
  adminClient,
  repoFullName,
  sourceType,
  sourcePlatform = "github",
  language = null,
  repoStars = null,
  repoPushedAt = null,
  ghHeaders,
  maxIssues = 25,
}: IndexRepoParams): Promise<{ indexed: number; fallbackUsed?: boolean; error?: string }> {
  const cleanRepo = String(repoFullName || "").trim();
  if (!cleanRepo || !cleanRepo.includes("/")) {
    return { indexed: 0, error: "Invalid repoFullName" };
  }

  const targetLabels =
    sourceType === "community" ? COMMUNITY_EXTENDED_LABELS : BEGINNER_LABELS;
  const labelUnion = targetLabels.map((l) => `"${l}"`).join(",");
  const baseExclusions =
    "-label:wontfix -label:duplicate -label:invalid -label:stale -label:question";

  const primaryQuery = `repo:${cleanRepo} is:issue is:open no:assignee -linked:pr label:${labelUnion} ${baseExclusions}`;

  try {
    const primaryRes = await searchGitHubRepoIssues(primaryQuery, maxIssues, ghHeaders);
    if (primaryRes.error) {
      return { indexed: 0, error: primaryRes.error };
    }

    let complete = primaryRes.complete;
    let rawItems = primaryRes.items.filter(isCleanOpenIssue);
    let fallbackUsed = false;

    // For maintainer-submitted Community Projects, if 0 labeled issues match
    // (common in newer repos where maintainers haven't tagged issues yet),
    // fall back to indexing latest open, unassigned issues excluding noise labels.
    if (rawItems.length === 0 && sourceType === "community") {
      const fallbackCap = Math.min(15, maxIssues);
      const fallbackQuery = `repo:${cleanRepo} is:issue is:open no:assignee -linked:pr ${baseExclusions}`;
      const fallbackRes = await searchGitHubRepoIssues(
        fallbackQuery,
        fallbackCap,
        ghHeaders
      );
      if (fallbackRes.error) return { indexed: 0, error: fallbackRes.error };
      complete = complete && fallbackRes.complete;
      if (fallbackRes.items.length > 0) {
        rawItems = fallbackRes.items.filter(isCleanOpenIssue);
        fallbackUsed = rawItems.length > 0;
      }
    }

    const nowIso = new Date().toISOString();

    const rows = rawItems.map((item) => ({
      source_platform: sourcePlatform,
      source_type: sourceType,
      external_id: String(item.id),
      issue_number: Number(item.number),
      repo_full_name: cleanRepo,
      repo_url: `https://github.com/${cleanRepo}`,
      issue_url: item.html_url,
      title: String(item.title || "").slice(0, 300),
      body: typeof item.body === "string" ? item.body.slice(0, 2000) : null,
      language: language || null,
      labels: Array.isArray(item.labels)
        ? item.labels
            .map((l: any) =>
              typeof l === "string"
                ? { name: l, color: "2B2E36" }
                : { name: l?.name || "", color: l?.color || "2B2E36" }
            )
            .filter((l: any) => l.name)
        : [],
      author_login: item.user?.login || null,
      author_avatar_url: item.user?.avatar_url || null,
      author_association: item.author_association || null,
      comments_count: Number(item.comments) || 0,
      reactions_count: Number(item.reactions?.total_count) || 0,
      repo_stars: typeof repoStars === "number" ? repoStars : null,
      repo_pushed_at: repoPushedAt || null,
      is_open: true,
      created_at_upstream: item.created_at || nowIso,
      updated_at_upstream: item.updated_at || item.created_at || nowIso,
      synced_at: nowIso,
    }));

    if (rows.length > 0) {
      const { error: upsertErr } = await adminClient
        .from("indexed_issues")
        .upsert(rows, {
          onConflict: "source_platform,repo_full_name,issue_number",
          ignoreDuplicates: false,
        });

      if (upsertErr) {
        return { indexed: 0, error: upsertErr.message };
      }
    }

    // Only complete raw results can prove that a prior issue disappeared.
    if (complete) {
      const activeNumbers = new Set(rows.map((r) => r.issue_number));
      const { data: existingOpen, error: readError } = await adminClient
        .from("indexed_issues")
        .select("id, issue_number")
        .eq("source_platform", sourcePlatform)
        .eq("repo_full_name", cleanRepo)
        .eq("is_open", true);

      if (readError) throw readError;
      const staleIds = (existingOpen || [])
        .filter((row: any) => !activeNumbers.has(row.issue_number))
        .map((row: any) => row.id);

      if (staleIds.length > 0) {
        const { error } = await adminClient
          .from("indexed_issues")
          .update({ is_open: false, synced_at: nowIso })
          .in("id", staleIds).lt("synced_at", nowIso);
        if (error) throw error;
      }
    }

    return { indexed: rows.length, fallbackUsed };
  } catch (err: any) {
    return { indexed: 0, error: err?.message || "Unexpected indexing error" };
  }
}
