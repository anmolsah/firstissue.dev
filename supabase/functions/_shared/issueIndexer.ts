// Shared helper to fetch open beginner-friendly GitHub issues for a repository
// and upsert them into public.indexed_issues.

const GITHUB_API_BASE = "https://api.github.com";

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
}: IndexRepoParams): Promise<{ indexed: number; error?: string }> {
  const cleanRepo = String(repoFullName || "").trim();
  if (!cleanRepo || !cleanRepo.includes("/")) {
    return { indexed: 0, error: "Invalid repoFullName" };
  }

  const query = `repo:${cleanRepo} is:issue is:open no:assignee -linked:pr (label:"good first issue" OR label:"help wanted" OR label:"beginner" OR label:"first-timers-only")`;
  const url = `${GITHUB_API_BASE}/search/issues?q=${encodeURIComponent(query)}&sort=updated&order=desc&per_page=${Math.min(50, Math.max(1, maxIssues))}`;

  try {
    const res = await fetch(url, { headers: ghHeaders });
    if (!res.ok) {
      const txt = await res.text().catch(() => "");
      return { indexed: 0, error: `GitHub search failed (${res.status}): ${txt.slice(0, 120)}` };
    }

    const data = await res.json();
    const rawItems: any[] = Array.isArray(data?.items) ? data.items : [];
    const nowIso = new Date().toISOString();

    const rows = rawItems
      .filter((item) => item && !item.pull_request && !item.locked)
      .map((item) => ({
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
          ? item.labels.map((l: any) =>
              typeof l === "string"
                ? { name: l, color: "2B2E36" }
                : { name: l?.name || "", color: l?.color || "2B2E36" }
            ).filter((l: any) => l.name)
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

    // Close out stale issues for this repo that are no longer open/unassigned
    // when we fetched the complete set (i.e. fewer than maxIssues returned).
    if (rawItems.length < maxIssues) {
      const activeNumbers = new Set(rows.map((r) => r.issue_number));
      const { data: existingOpen } = await adminClient
        .from("indexed_issues")
        .select("id, issue_number")
        .eq("source_platform", sourcePlatform)
        .eq("repo_full_name", cleanRepo)
        .eq("is_open", true);

      const staleIds = (existingOpen || [])
        .filter((row: any) => !activeNumbers.has(row.issue_number))
        .map((row: any) => row.id);

      if (staleIds.length > 0) {
        await adminClient
          .from("indexed_issues")
          .update({ is_open: false, synced_at: nowIso })
          .in("id", staleIds);
      }
    }

    return { indexed: rows.length };
  } catch (err: any) {
    return { indexed: 0, error: err?.message || "Unexpected indexing error" };
  }
}
