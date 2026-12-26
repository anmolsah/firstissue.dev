// Supabase Edge Function: sync-indexed-issues
// Periodically syncs PR-listed repos from data/community-projects.json into
// public.community_projects, and extracts open beginner-friendly issues from all
// approved community_projects + active trusted_repos into public.indexed_issues.
// Deploy: supabase functions deploy sync-indexed-issues

import { serve } from "https://deno.land/std@0.177.0/http/server.ts";
import { createAdminClient } from "../_shared/supabaseClient.ts";
import { indexRepoBeginnerIssues } from "../_shared/issueIndexer.ts";

const GITHUB_API_BASE = "https://api.github.com";
const RAW_COMMUNITY_JSON_URL =
  "https://raw.githubusercontent.com/anmolsah/firstissue.dev/main/data/community-projects.json";

interface PrCommunityEntry {
  repo: string;
  category?: string;
  language?: string;
  description?: string;
}

function extractOwnerRepo(
  repoUrl?: string | null,
  org?: string | null,
  name?: string | null
): string | null {
  if (repoUrl) {
    const match = String(repoUrl).match(/github\.com\/([^/]+)\/([^/?#]+)/i);
    if (match) return `${match[1]}/${match[2].replace(/\.git$/i, "")}`;
    if (/^[a-zA-Z0-9._-]+\/[a-zA-Z0-9._-]+$/.test(String(repoUrl).trim())) {
      return String(repoUrl).trim();
    }
  }
  if (org && name) return `${org}/${name}`;
  return null;
}

async function loadPrCommunityEntries(supplied?: unknown): Promise<PrCommunityEntry[]> {
  if (Array.isArray(supplied) && supplied.length > 0) {
    return supplied as PrCommunityEntry[];
  }
  try {
    const res = await fetch(RAW_COMMUNITY_JSON_URL, {
      headers: { "User-Agent": "FirstIssue.dev-Issue-Indexer" },
    });
    if (!res.ok) return [];
    const parsed = await res.json();
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function syncPrEntriesToCommunityTable(
  adminClient: any,
  entries: PrCommunityEntry[],
  ghHeaders: Record<string, string>
): Promise<
  Array<{
    repoFullName: string;
    language: string | null;
    stars: number | null;
    pushedAt: string | null;
  }>
> {
  const synced: Array<{
    repoFullName: string;
    language: string | null;
    stars: number | null;
    pushedAt: string | null;
  }> = [];

  for (const entry of entries) {
    const slug = extractOwnerRepo(entry?.repo);
    if (!slug) continue;
    const [fallbackOwner, fallbackName] = slug.split("/");

    let repoMeta: any = null;
    try {
      const metaRes = await fetch(`${GITHUB_API_BASE}/repos/${slug}`, {
        headers: ghHeaders,
      });
      if (metaRes.ok) {
        repoMeta = await metaRes.json();
      }
    } catch {
      // Fall back to static JSON fields if GitHub REST call fails
    }

    if (repoMeta?.archived || repoMeta?.disabled) continue;

    const canonicalFullName: string = repoMeta?.full_name || slug;
    const language: string | null = repoMeta?.language || entry.language || null;
    const stars: number = typeof repoMeta?.stargazers_count === "number" ? repoMeta.stargazers_count : 0;
    const forks: number = typeof repoMeta?.forks_count === "number" ? repoMeta.forks_count : 0;
    const pushedAt: string | null = repoMeta?.pushed_at || null;
    const nowIso = new Date().toISOString();

    try {
      const { data: existing, error: lookupError } = await adminClient
        .from("community_projects")
        .select("id")
        .eq("repo_full_name", canonicalFullName)
        .maybeSingle();

      if (lookupError) throw lookupError;
      if (existing?.id && !repoMeta) continue;
      if (existing?.id) {
        const { error } = await adminClient
          .from("community_projects")
          .update({
            description: repoMeta?.description || entry.description || null,
            language,
            category: entry.category || "DevTools",
            stars,
            forks,
            homepage: repoMeta?.homepage || null,
            license_spdx: repoMeta?.license?.spdx_id || null,
            last_pushed_at: pushedAt,
            status: "approved",
            updated_at: nowIso,
          })
          .eq("id", existing.id);
        if (error) throw error;
      } else {
        const { error } = await adminClient.from("community_projects").insert({
          repo_full_name: canonicalFullName,
          owner: repoMeta?.owner?.login || fallbackOwner,
          repo_name: repoMeta?.name || fallbackName,
          html_url: repoMeta?.html_url || `https://github.com/${canonicalFullName}`,
          homepage: repoMeta?.homepage || null,
          description: repoMeta?.description || entry.description || null,
          language,
          category: entry.category || "DevTools",
          stars,
          forks,
          license_spdx: repoMeta?.license?.spdx_id || null,
          last_pushed_at: pushedAt,
          status: "approved",
          submission_note: "Synced from data/community-projects.json",
          updated_at: nowIso,
        });
        if (error) throw error;
      }
    } catch {
      console.warn("Community metadata sync skipped", canonicalFullName);
      continue;
    }

    synced.push({
      repoFullName: canonicalFullName,
      language,
      stars,
      pushedAt,
    });
  }

  return synced;
}

serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { status: 200 });
  }

  try {
    // Require service-role authorization (invoked by GitHub Actions cron or admin)
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
    const authHeader = req.headers.get("Authorization") || "";
    if (!serviceRoleKey || authHeader !== `Bearer ${serviceRoleKey}`) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { "Content-Type": "application/json" },
      });
    }

    const body = await req.json().catch(() => ({}));
    const limit = Math.min(60, Math.max(1, Number(body.limit) || 25));
    const maxIssuesPerRepo = Math.min(30, Math.max(5, Number(body.maxIssuesPerRepo) || 20));

    const adminClient = createAdminClient();
    const ghToken =
      Deno.env.get("GITHUB_API_TOKEN") ||
      Deno.env.get("GITHUB_TOKEN") ||
      Deno.env.get("GH_TOKEN") ||
      "";
    const ghHeaders: Record<string, string> = {
      Accept: "application/vnd.github+json",
      "User-Agent": "FirstIssue.dev-Issue-Indexer",
      ...(ghToken ? { Authorization: `Bearer ${ghToken}` } : {}),
    };

    // PR submissions join the same rotation as form submissions. Metadata
    // updates must not influence issue refresh priority.
    const entries = await loadPrCommunityEntries(body.prCommunityRepos);
    const registered = await syncPrEntriesToCommunityTable(adminClient, entries, ghHeaders);
    const [community, trusted] = await Promise.all([
      adminClient.from("community_projects")
        .select("id,repo_full_name,language,stars,last_pushed_at").eq("status", "approved")
        .order("issue_index_attempted_at", { nullsFirst: true }).order("id").limit(limit),
      adminClient.from("trusted_repos")
        .select("id,github_url,organization,name,language,stars").eq("is_active", true)
        .order("issue_index_attempted_at", { nullsFirst: true }).order("id").limit(limit),
    ]);
    if (community.error || trusted.error) throw new Error("Cannot read indexing queues");
    const candidates = (community.data || []).map(row => ({
      ...row, repoFullName: extractOwnerRepo(row.repo_full_name), sourceType: "community" as const,
    }));
    const { data: approved, error: namesError } = await adminClient.from("community_projects")
      .select("repo_full_name").eq("status", "approved");
    if (namesError) throw new Error("Cannot check repository ownership");
    const names = new Set(approved.map(row => row.repo_full_name.toLowerCase()));
    const trustedRows = (trusted.data || []).map(row => ({
      ...row, repoFullName: extractOwnerRepo(row.github_url, row.organization, row.name),
      last_pushed_at: null, sourceType: "trusted" as const,
    }));
    // Community indexing uses more labels. Never replace its rows with the
    // narrower trusted search, even when the community repo is on a later page.
    const skipped = trustedRows.filter(row => !row.repoFullName || names.has(row.repoFullName.toLowerCase()));
    if (skipped.length) {
      const { error } = await adminClient.from("trusted_repos")
        .update({ issue_index_attempted_at: new Date().toISOString() }).in("id", skipped.map(row => row.id));
      if (error) throw new Error("Cannot advance duplicate trusted entries");
    }
    const curated = trustedRows.filter(row => !skipped.includes(row));
    const communitySlots = Math.max(1, limit - Math.ceil(limit / 5));
    const targets = [...candidates.slice(0, communitySlots), ...curated, ...candidates.slice(communitySlots)]
      .filter(row => row.repoFullName).slice(0, limit);

    let reposSynced = 0;
    let issuesIndexed = 0;
    const errors: string[] = [];

    // Process sequentially with a ~2.1s pause to respect GitHub Search API (30 req/min authenticated)
    for (const target of targets) {
      const res = await indexRepoBeginnerIssues({
        adminClient,
        repoFullName: target.repoFullName!,
        sourceType: target.sourceType,
        language: target.language,
        repoStars: target.stars,
        repoPushedAt: target.last_pushed_at,
        ghHeaders,
        maxIssues: maxIssuesPerRepo,
      });

      if (res.error) {
        errors.push(`${target.repoFullName}: ${res.error}`);
      } else {
        reposSynced += 1;
        issuesIndexed += res.indexed;
      }
      // Rotate even on failures so one unavailable repo cannot block the queue.
      const table = target.sourceType === "community" ? "community_projects" : "trusted_repos";
      const { error } = await adminClient.from(table).update({
        issue_index_attempted_at: new Date().toISOString(),
        ...(table === "community_projects" && !res.error ? { good_first_issue_count: res.indexed } : {}),
      }).eq("id", target.id);
      if (error) throw new Error("Could not advance indexing queue");

      await new Promise((r) => setTimeout(r, 2100));
    }

    const { count: totalOpenIndexedIssues } = await adminClient
      .from("indexed_issues")
      .select("id", { count: "exact", head: true })
      .eq("is_open", true);

    return new Response(
      JSON.stringify({
        success: reposSynced > 0,
        prCommunityReposSynced: registered.length,
        reposAttempted: targets.length,
        reposSynced,
        issuesIndexed,
        totalOpenIndexedIssues: totalOpenIndexedIssues ?? null,
        errors: errors.slice(0, 10),
      }),
      { status: reposSynced ? 200 : 503, headers: { "Content-Type": "application/json" } }
    );
  } catch (err: any) {
    console.error("[sync-indexed-issues] error:", err);
    return new Response(
      JSON.stringify({ success: false, error: err?.message || "Internal server error" }),
      { status: 500, headers: { "Content-Type": "application/json" } }
    );
  }
});
