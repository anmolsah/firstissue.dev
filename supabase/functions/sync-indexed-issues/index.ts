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
      const { data: existing } = await adminClient
        .from("community_projects")
        .select("id")
        .ilike("repo_full_name", canonicalFullName)
        .maybeSingle();

      if (existing?.id) {
        await adminClient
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
      } else {
        await adminClient.from("community_projects").insert({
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
      }
    } catch (err) {
      console.warn(`[sync-indexed-issues] community_projects sync skipped for ${canonicalFullName}:`, err);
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

    const targets: Array<{
      repoFullName: string;
      sourceType: "community" | "trusted";
      language: string | null;
      stars: number | null;
      pushedAt: string | null;
    }> = [];
    const seen = new Set<string>();

    // 0. Sync PR-added repos from data/community-projects.json first so they are always indexed
    const prEntries = await loadPrCommunityEntries(body.prCommunityRepos);
    const syncedPrRepos = await syncPrEntriesToCommunityTable(adminClient, prEntries, ghHeaders);
    for (const prRepo of syncedPrRepos) {
      const key = prRepo.repoFullName.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      targets.push({
        repoFullName: prRepo.repoFullName,
        sourceType: "community",
        language: prRepo.language,
        stars: prRepo.stars,
        pushedAt: prRepo.pushedAt,
      });
    }

    // 1. Prioritize approved community_projects from DB
    const { data: communityRows } = await adminClient
      .from("community_projects")
      .select("repo_full_name, language, stars, last_pushed_at")
      .eq("status", "approved")
      .order("updated_at", { ascending: false })
      .limit(limit);

    for (const row of communityRows || []) {
      if (targets.length >= limit) break;
      const slug = extractOwnerRepo(row.repo_full_name);
      if (!slug || seen.has(slug.toLowerCase())) continue;
      seen.add(slug.toLowerCase());
      targets.push({
        repoFullName: slug,
        sourceType: "community",
        language: row.language || null,
        stars: typeof row.stars === "number" ? row.stars : null,
        pushedAt: row.last_pushed_at || null,
      });
    }

    // 2. Fill remaining quota with active trusted_repos
    if (targets.length < limit) {
      const { data: trustedRows } = await adminClient
        .from("trusted_repos")
        .select("github_url, organization, name, language, stars")
        .eq("is_active", true)
        .order("stars", { ascending: false })
        .limit(limit);

      for (const row of trustedRows || []) {
        if (targets.length >= limit) break;
        const slug = extractOwnerRepo(row.github_url, row.organization, row.name);
        if (!slug || seen.has(slug.toLowerCase())) continue;
        seen.add(slug.toLowerCase());
        targets.push({
          repoFullName: slug,
          sourceType: "trusted",
          language: row.language || null,
          stars: typeof row.stars === "number" ? row.stars : null,
          pushedAt: null,
        });
      }
    }

    let reposSynced = 0;
    let issuesIndexed = 0;
    const errors: string[] = [];

    // Process sequentially with a ~2.1s pause to respect GitHub Search API (30 req/min authenticated)
    for (const target of targets) {
      const res = await indexRepoBeginnerIssues({
        adminClient,
        repoFullName: target.repoFullName,
        sourceType: target.sourceType,
        language: target.language,
        repoStars: target.stars,
        repoPushedAt: target.pushedAt,
        ghHeaders,
        maxIssues: maxIssuesPerRepo,
      });

      if (res.error) {
        errors.push(`${target.repoFullName}: ${res.error}`);
      } else {
        reposSynced += 1;
        issuesIndexed += res.indexed;

        // Keep good_first_issue_count fresh on community_projects cards
        if (target.sourceType === "community") {
          try {
            await adminClient
              .from("community_projects")
              .update({
                good_first_issue_count: res.indexed,
                updated_at: new Date().toISOString(),
              })
              .ilike("repo_full_name", target.repoFullName);
          } catch {
            // Non-critical metadata update
          }
        }
      }

      await new Promise((r) => setTimeout(r, 2100));
    }

    const { count: totalOpenIndexedIssues } = await adminClient
      .from("indexed_issues")
      .select("id", { count: "exact", head: true })
      .eq("is_open", true);

    return new Response(
      JSON.stringify({
        success: true,
        prCommunityReposSynced: syncedPrRepos.length,
        reposAttempted: targets.length,
        reposSynced,
        issuesIndexed,
        totalOpenIndexedIssues: totalOpenIndexedIssues ?? null,
        errors: errors.slice(0, 10),
      }),
      { headers: { "Content-Type": "application/json" } }
    );
  } catch (err: any) {
    console.error("[sync-indexed-issues] error:", err);
    return new Response(
      JSON.stringify({ success: false, error: err?.message || "Internal server error" }),
      { status: 500, headers: { "Content-Type": "application/json" } }
    );
  }
});
