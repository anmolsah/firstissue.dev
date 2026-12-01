// Supabase Edge Function: sync-indexed-issues
// Periodically extracts open beginner-friendly issues from approved community_projects
// and active trusted_repos into public.indexed_issues so they appear in ExplorePage
// and provide a live, auditable tracked-issues count.
// Deploy: supabase functions deploy sync-indexed-issues

import { serve } from "https://deno.land/std@0.177.0/http/server.ts";
import { createAdminClient } from "../_shared/supabaseClient.ts";
import { indexRepoBeginnerIssues } from "../_shared/issueIndexer.ts";

function extractOwnerRepo(repoUrl?: string | null, org?: string | null, name?: string | null): string | null {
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

    // 1. Prioritize approved community_projects first
    const { data: communityRows } = await adminClient
      .from("community_projects")
      .select("repo_full_name, language, stars, last_pushed_at")
      .eq("status", "approved")
      .order("updated_at", { ascending: false })
      .limit(limit);

    for (const row of communityRows || []) {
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

    // Process sequentially with a tiny pause to respect GitHub Search API (30 req/min authenticated)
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
      }

      // ~2.1s spacing keeps us safely under GitHub's 30 search req/min ceiling
      await new Promise((r) => setTimeout(r, 2100));
    }

    const { count: totalOpenIndexedIssues } = await adminClient
      .from("indexed_issues")
      .select("id", { count: "exact", head: true })
      .eq("is_open", true);

    return new Response(
      JSON.stringify({
        success: true,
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
