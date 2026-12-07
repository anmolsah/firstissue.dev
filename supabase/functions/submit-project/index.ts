// Supabase Edge Function: submit-project
// Validates a submitted GitHub repository against live GitHub API quality checks
// and persists it into public.community_projects.
// Deploy: supabase functions deploy submit-project

import { serve } from "https://deno.land/std@0.177.0/http/server.ts";
import { createUserClient, createAdminClient } from "../_shared/supabaseClient.ts";
import { getCorsHeaders } from "../_shared/cors.ts";
import { indexRepoBeginnerIssues } from "../_shared/issueIndexer.ts";

const VALID_CATEGORIES = new Set([
  "DevTools",
  "AI/ML",
  "Frontend",
  "Backend",
  "Infrastructure",
  "Data",
  "Security",
  "Mobile",
  "Other",
]);

function parseRepoInput(raw: string): { owner: string; repo: string } | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim().replace(/\/+$/, "").replace(/\.git$/i, "");
  if (!trimmed) return null;

  // Match full GitHub URL
  const urlMatch = trimmed.match(
    /^(?:https?:\/\/)?(?:www\.)?github\.com\/([a-zA-Z0-9._-]+)\/([a-zA-Z0-9._-]+)(?:\/.*)?$/i
  );
  if (urlMatch) {
    return { owner: urlMatch[1], repo: urlMatch[2] };
  }

  // Match owner/repo shorthand
  const slugMatch = trimmed.match(/^([a-zA-Z0-9._-]+)\/([a-zA-Z0-9._-]+)$/);
  if (slugMatch) {
    return { owner: slugMatch[1], repo: slugMatch[2] };
  }

  return null;
}

serve(async (req: Request) => {
  const corsHeaders = getCorsHeaders(req);
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    // 1. Authenticate caller
    let user = null;
    try {
      const userClient = createUserClient(req);
      const { data, error } = await userClient.auth.getUser();
      if (error || !data?.user) throw new Error(error?.message || "Invalid session");
      user = data.user;
    } catch (authErr: any) {
      return new Response(
        JSON.stringify({ error: "Please sign in with GitHub to submit a project." }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const body = await req.json().catch(() => ({}));
    const parsed = parseRepoInput(body.repoUrl || body.repo || "");
    if (!parsed) {
      return new Response(
        JSON.stringify({
          error: "Enter a valid GitHub repository URL or owner/repo (e.g., https://github.com/owner/repo).",
        }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const category = VALID_CATEGORIES.has(body.category) ? body.category : "DevTools";
    const submissionNote =
      typeof body.note === "string" ? body.note.trim().slice(0, 300) || null : null;

    const adminClient = createAdminClient();

    // Resolve GitHub token: prefer server secret (GITHUB_API_TOKEN / GITHUB_TOKEN / GH_TOKEN),
    // falling back to the signed-in user's stored GitHub OAuth token so we never hit unauth rate limits.
    let githubToken =
      Deno.env.get("GITHUB_API_TOKEN") ||
      Deno.env.get("GITHUB_TOKEN") ||
      Deno.env.get("GH_TOKEN") ||
      "";
    if (!githubToken) {
      try {
        const { data: prof } = await adminClient
          .from("profiles")
          .select("github_token")
          .eq("id", user.id)
          .maybeSingle();
        if (prof?.github_token) githubToken = prof.github_token;
      } catch {
        // continue cleanly
      }
    }

    const ghHeaders: Record<string, string> = {
      Accept: "application/vnd.github+json",
      "User-Agent": "FirstIssue.dev-Project-Validator",
    };
    if (githubToken) {
      ghHeaders.Authorization = `Bearer ${githubToken}`;
    }

    // 2. Fetch live repository metadata, community profile, and open contributor issues in parallel
    // Use valid comma-separated label union (avoiding GitHub's broken parenthesized OR parser)
    const repoEndpoint = `https://api.github.com/repos/${parsed.owner}/${parsed.repo}`;
    const communityEndpoint = `${repoEndpoint}/community/profile`;
    const issuesQuery = `repo:${parsed.owner}/${parsed.repo} is:issue is:open no:assignee -linked:pr label:"good first issue","help wanted","beginner","beginner-friendly","first-timers-only","easy","starter","up-for-grabs","documentation","docs","bug","enhancement"`;
    const issuesEndpoint = `https://api.github.com/search/issues?q=${encodeURIComponent(issuesQuery)}&per_page=1`;

    const [repoRes, communityRes, issuesRes] = await Promise.all([
      fetch(repoEndpoint, { headers: ghHeaders }),
      fetch(communityEndpoint, { headers: ghHeaders }).catch(() => null),
      fetch(issuesEndpoint, { headers: ghHeaders }).catch(() => null),
    ]);

    if (repoRes.status === 404) {
      return new Response(
        JSON.stringify({ error: `Repository "${parsed.owner}/${parsed.repo}" was not found or is private.` }),
        { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (!repoRes.ok) {
      return new Response(
        JSON.stringify({ error: `GitHub API returned ${repoRes.status}. Please try again shortly.` }),
        { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const repoData = await repoRes.json();

    if (repoData.private) {
      return new Response(
        JSON.stringify({ error: "Only public open-source repositories can be submitted." }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (repoData.archived) {
      return new Response(
        JSON.stringify({ error: "Archived repositories cannot be listed on FirstIssue.dev." }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const communityData = communityRes && communityRes.ok ? await communityRes.json() : null;
    const issuesData = issuesRes && issuesRes.ok ? await issuesRes.json() : null;

    const openIssuesCount = Number(repoData.open_issues_count) || 0;
    const goodFirstIssueCount = Number(issuesData?.total_count) || 0;
    const hasContributing = Boolean(communityData?.files?.contributing);
    const hasReadme = Boolean(communityData?.files?.readme);
    const licenseSpdx =
      repoData.license?.spdx_id && repoData.license.spdx_id !== "NOASSERTION"
        ? repoData.license.spdx_id
        : null;

    const pushedAt = repoData.pushed_at ? new Date(repoData.pushed_at) : null;
    const daysSincePush = pushedAt
      ? (Date.now() - pushedAt.getTime()) / (1000 * 60 * 60 * 24)
      : 9999;
    const isRecentlyActive = daysSincePush <= 180;

    const qualityChecks = {
      not_archived: !repoData.archived,
      has_license: Boolean(licenseSpdx),
      has_readme: hasReadme,
      has_contributing: hasContributing,
      recently_active: isRecentlyActive,
      has_open_issues: openIssuesCount >= 3,
      open_issues_count: openIssuesCount,
      has_beginner_issues: goodFirstIssueCount >= 1,
      good_first_issue_count: goodFirstIssueCount,
    };

    // Auto-approve public, non-archived, active repos with a README and at least 3 open issues
    const autoApproved =
      qualityChecks.not_archived &&
      qualityChecks.recently_active &&
      qualityChecks.has_readme &&
      qualityChecks.has_open_issues;

    const status = autoApproved ? "approved" : "pending";
    const canonicalFullName = repoData.full_name || `${parsed.owner}/${parsed.repo}`;

    const submittedByUsername =
      user.user_metadata?.user_name ||
      user.user_metadata?.preferred_username ||
      null;

    // Check if already submitted
    const { data: existing } = await adminClient
      .from("community_projects")
      .select("id, repo_full_name, status")
      .ilike("repo_full_name", canonicalFullName)
      .maybeSingle();

    if (existing) {
      return new Response(
        JSON.stringify({
          error: `${existing.repo_full_name} is already in the directory (status: ${existing.status}).`,
          already_exists: true,
        }),
        { status: 409, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const record = {
      repo_full_name: canonicalFullName,
      owner: repoData.owner?.login || parsed.owner,
      repo_name: repoData.name || parsed.repo,
      html_url: repoData.html_url || `https://github.com/${canonicalFullName}`,
      homepage: repoData.homepage || null,
      description: repoData.description || null,
      language: repoData.language || null,
      category,
      stars: Number(repoData.stargazers_count) || 0,
      forks: Number(repoData.forks_count) || 0,
      good_first_issue_count: goodFirstIssueCount,
      license_spdx: licenseSpdx,
      has_contributing: hasContributing,
      last_pushed_at: repoData.pushed_at || null,
      status,
      submission_note: submissionNote,
      quality_checks: qualityChecks,
      submitted_by: user.id,
      submitted_by_username: submittedByUsername,
      updated_at: new Date().toISOString(),
    };

    const { data: inserted, error: insertError } = await adminClient
      .from("community_projects")
      .insert(record)
      .select("*")
      .single();

    if (insertError) {
      console.error("[submit-project] DB insert error:", insertError);
      return new Response(
        JSON.stringify({ error: "Could not save project submission. Please ensure the migration is applied." }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Immediately index open issues into public.indexed_issues for approved repos
    // and keep good_first_issue_count synced with the indexed count (including unlabeled fallback).
    let indexedIssuesCount = 0;
    if (autoApproved) {
      const idxResult = await indexRepoBeginnerIssues({
        adminClient,
        repoFullName: canonicalFullName,
        sourceType: "community",
        language: record.language,
        repoStars: record.stars,
        repoPushedAt: record.last_pushed_at,
        ghHeaders,
        maxIssues: 30,
      });
      if (idxResult.error) {
        console.warn("[submit-project] Issue indexing skipped/failed:", idxResult.error);
      } else {
        indexedIssuesCount = idxResult.indexed;
        if (indexedIssuesCount > 0 && indexedIssuesCount !== record.good_first_issue_count) {
          await adminClient
            .from("community_projects")
            .update({ good_first_issue_count: indexedIssuesCount })
            .eq("id", inserted.id);
          inserted.good_first_issue_count = indexedIssuesCount;
        }
      }
    }

    return new Response(
      JSON.stringify({
        project: inserted,
        status,
        quality_checks: qualityChecks,
        indexed_issues_count: indexedIssuesCount,
        message: autoApproved
          ? indexedIssuesCount > 0
            ? `${canonicalFullName} passed all checks — ${indexedIssuesCount} beginner issues are now live in Explore!`
            : `${canonicalFullName} passed all automated checks and is now live in Explore!`
          : `${canonicalFullName} was submitted for maintainer review (needs ≥3 open beginner issues, a valid license, and recent activity for instant approval).`,
      }),
      { status: 201, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err: any) {
    console.error("[submit-project] Unexpected error:", err);
    return new Response(
      JSON.stringify({ error: err?.message || "Internal server error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
