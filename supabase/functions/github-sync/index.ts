import { monitorEdge } from "../_shared/edgeMetrics.ts";
import { storedGitHubToken } from "../_shared/githubConnection.ts";
// Supabase Edge Function: GitHub Sync
// Deploy: supabase functions deploy github-sync

import { serve } from "https://deno.land/std@0.177.0/http/server.ts";
import { createAdminClient, createUserClient } from '../_shared/supabaseClient.ts';
import {
  linkedIssuesByPR,
  normalizeGitHubUrl,
  loadUserDiscoverySignals,
  resolveFirstIssueAttribution,
} from '../_shared/attribution.ts';

const ALLOWED_ORIGINS = [
  "https://firstissue.dev",
  "https://www.firstissue.dev",
  "http://localhost:5173",
  "http://localhost:3000",
];

const getCorsHeaders = (req: Request) => {
  const origin = req.headers.get("Origin") || "";
  const allowedOrigin = ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
  return {
    "Access-Control-Allow-Origin": allowedOrigin,
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  };
};

const GITHUB_API_BASE = "https://api.github.com";

// Concurrency limiter — process N promises at a time to avoid GitHub secondary rate limits
async function batchProcess<T, R>(
  items: T[],
  processor: (item: T) => Promise<R>,
  batchSize = 5
): Promise<{ index: number; value: R }[]> {
  const results: { index: number; value: R }[] = [];
  for (let i = 0; i < items.length; i += batchSize) {
    const batch = items.slice(i, i + batchSize);
    const batchResults = await Promise.allSettled(batch.map(processor));
    for (let j = 0; j < batchResults.length; j++) {
      const result = batchResults[j];
      if (result.status === "fulfilled") {
        results.push({ index: i + j, value: result.value });
      }
    }
  }
  return results;
}

const fetchGitHub = async (endpoint: string, token: string) => {
  const response = await fetch(`${GITHUB_API_BASE}${endpoint}`, {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/vnd.github.v3+json",
    },
  });

  if (!response.ok) {
    // Handle rate limiting gracefully
    if (response.status === 403 || response.status === 429) {
      const retryAfter = response.headers.get("Retry-After");
      throw new Error(`GitHub rate limit exceeded. Retry after ${retryAfter || '60'} seconds.`);
    }
    throw new Error(`GitHub API error: ${response.status} ${response.statusText}`);
  }
  return response.json();
};

const parseGitHubUrl = (url: string) => {
  const regex = /github\.com\/([^\/]+)\/([^\/]+)\/(issues|pull)\/(\d+)/;
  const match = url.match(regex);
  if (!match) return null;
  return {
    owner: match[1],
    repo: match[2],
    type: match[3],
    number: parseInt(match[4]),
  };
};

serve(monitorEdge("github-sync", async (req: Request) => {
  const corsHeaders = getCorsHeaders(req);

  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    // 1. Initialize Supabase Client (via shared pooling-optimized factory)
    const supabaseClient = createUserClient(req);

    // 2. Get the user identity securely
    const { data: { user }, error: userError } = await supabaseClient.auth.getUser();
    if (userError || !user) throw new Error("Unauthorized");

    const admin = createAdminClient();
    const token = await storedGitHubToken(admin, user.id);
    if (!token) throw new Error("Reconnect your GitHub account to sync contributions.");
    const github = await fetchGitHub("/user", token);
    const githubId = user.identities?.find((i) => i.provider === 'github')?.id;
    if (!githubId || String(github.id) !== githubId) {
      throw new Error("Reconnect the GitHub account linked to this profile.");
    }
    const username = github.login;

    // 4. Fetch GitHub Data + FirstIssue discovery signals in parallel
    const [assignments, authors, discoverySignals] = await Promise.all([
      fetchGitHub(`/search/issues?q=assignee:${username}+is:issue&per_page=100`, token),
      fetchGitHub(`/search/issues?q=author:${username}+is:pr&per_page=100&sort=updated`, token),
      loadUserDiscoverySignals(supabaseClient, user.id),
    ]);

    if ([assignments, authors].some(page => page.incomplete_results || !Array.isArray(page.items))) {
      throw new Error("GitHub returned incomplete results. Please retry sync.");
    }
    const assignedIssues: any[] = assignments.items;
    const pullRequests: any[] = authors.items.filter((pr: any) => pr.user?.id === github.id);
    console.log(`Found ${assignedIssues.length} assigned issues and ${pullRequests.length} PRs`);

    // One PR can close multiple issues. Attach it to at most one assignment
    // and retain the exact discovered URL even for cross-repository fixes.
    const links = await linkedIssuesByPR(pullRequests, token);
    if (pullRequests.some((pr: any) => !links.has(pr.node_id))) {
      throw new Error("GitHub could not confirm linked issues. Your previous sync is intact. Please retry.");
    }
    const assigned = new Set(assignedIssues.filter((issue: any) =>
      issue.assignees?.some((account: any) => account.id === github.id)
    ).map((issue: any) => normalizeGitHubUrl(issue.html_url)));
    const assignedPRs = new Map<string, any>();
    const attached = new Set<string>();
    const attributionFor = (pr: any) => resolveFirstIssueAttribution(
      discoverySignals, links.get(pr?.node_id) ?? [], pr?.created_at
    );
    for (const pr of pullRequests) {
      const parsed = parseGitHubUrl(pr.html_url);
      if (!parsed) continue;
      const credited = attributionFor(pr).attributed_issue_url;
      const targets = credited ? [credited] : links.get(pr.node_id) ?? [];
      const prefix = `https://github.com/${parsed.owner}/${parsed.repo}/issues/`.toLowerCase();
      const target = targets.find(url => url.startsWith(prefix) && assigned.has(url) && !assignedPRs.has(url));
      if (!target) continue;
      assignedPRs.set(target, { ...pr, _parsed: parsed });
      attached.add(pr.node_id);
    }

    // 6. Process Assigned Issues — use the PR map for linking instead of individual API calls
    const contributions: any[] = [];

    // Collect PRs that need detail fetches (only when we can't determine merge status from search)
    const prsNeedingDetails: { pr: any; parsed: any; contributionIndex: number }[] = [];

    for (const issue of assignedIssues) {
      if (!issue.assignees?.some((account: any) => account.id === github.id)) continue;
      const parsed = parseGitHubUrl(issue.html_url);
      if (!parsed) continue;

      const contribution: any = {
        user_id: user.id,
        github_issue_number: parsed.number,
        github_repo_owner: parsed.owner,
        github_repo_name: parsed.repo,
        issue_url: issue.html_url,
        issue_title: issue.title,
        issue_state: issue.state,
        is_assigned: true,
        // Search provides the issue creation date, not the assignment date.
        assigned_at: null,
        pr_url: null, pr_number: null, pr_title: null, pr_status: null,
        pr_created_at: null, pr_closed_at: null, pr_merged_at: null,
        language: issue.repository?.language || null,
        labels: issue.labels?.map((l: any) => l.name) || [],
        last_synced_at: new Date().toISOString(),
      };

      const linkedPR = assignedPRs.get(normalizeGitHubUrl(issue.html_url));
      if (linkedPR) {
        const prParsed = linkedPR._parsed;
        contribution.pr_url = linkedPR.html_url;
        contribution.pr_number = prParsed.number;
        contribution.pr_title = linkedPR.title;
        contribution.pr_created_at = linkedPR.created_at;
        contribution.pr_closed_at = linkedPR.closed_at;

        // The search API includes `pull_request.merged_at` if merged
        if (linkedPR.pull_request?.merged_at) {
          contribution.pr_status = 'merged';
          contribution.pr_merged_at = linkedPR.pull_request.merged_at;
        } else if (linkedPR.state === 'closed') {
          // Need a detail fetch to confirm if it was merged or just closed
          prsNeedingDetails.push({
            pr: linkedPR,
            parsed: prParsed,
            contributionIndex: contributions.length,
          });
          contribution.pr_status = linkedPR.state; // Temporary, will be updated
        } else {
          contribution.pr_status = linkedPR.draft ? 'draft' : linkedPR.state;
        }
      }

      Object.assign(contribution, attributionFor(linkedPR));
      contributions.push(contribution);
    }

    // 7. Process PRs not already linked to issues
    for (const pr of pullRequests) {
      const parsed = parseGitHubUrl(pr.html_url);
      if (!parsed) continue;

      if (!attached.has(pr.node_id)) {
        const contribution: any = {
          user_id: user.id,
          github_issue_number: pr.number,
          github_repo_owner: parsed.owner,
          github_repo_name: parsed.repo,
          issue_url: pr.html_url,
          issue_title: pr.title,
          issue_state: pr.state,
          pr_url: pr.html_url,
          pr_number: parsed.number,
          pr_title: pr.title,
          pr_created_at: pr.created_at,
          pr_closed_at: pr.closed_at,
          pr_merged_at: null,
          is_assigned: false,
          assigned_at: null,
          language: pr.repository?.language || null,
          labels: pr.labels?.map((l: any) => l.name) || [],
          last_synced_at: new Date().toISOString(),
        };

        // Use pull_request.merged_at from search results to avoid detail fetch
        if (pr.pull_request?.merged_at) {
          contribution.pr_status = 'merged';
          contribution.pr_merged_at = pr.pull_request.merged_at;
        } else if (pr.state === 'closed') {
          // Closed but not merged according to search — need detail fetch to confirm
          prsNeedingDetails.push({
            pr,
            parsed,
            contributionIndex: contributions.length,
          });
          contribution.pr_status = pr.state;
        } else {
          contribution.pr_status = pr.draft ? 'draft' : pr.state;
        }

        Object.assign(contribution, attributionFor(pr));
        contributions.push(contribution);
      }
    }

    // 8. Batch-fetch PR details ONLY for closed PRs where we need to confirm merge status
    // This replaces the old N+1 pattern — typically only ~10-20% of PRs are closed
    if (prsNeedingDetails.length > 0) {
      console.log(`Fetching details for ${prsNeedingDetails.length} closed PRs (batch)`);

      const detailResults = await batchProcess(
        prsNeedingDetails,
        async ({ parsed }) => {
          return await fetchGitHub(`/repos/${parsed.owner}/${parsed.repo}/pulls/${parsed.number}`, token);
        },
        5 // Process 5 at a time to stay under GitHub's secondary rate limit
      );

      if (detailResults.length !== prsNeedingDetails.length) throw new Error("Incomplete GitHub merge status. Please retry sync.");
      // Update contributions with detailed merge status
      for (const { index, value: detail } of detailResults) {
        const { contributionIndex } = prsNeedingDetails[index];
        if (detail && contributions[contributionIndex]) {
          contributions[contributionIndex].pr_status = detail.merged_at ? 'merged' : detail.state;
          contributions[contributionIndex].pr_merged_at = detail.merged_at || null;
          contributions[contributionIndex].pr_closed_at = detail.closed_at || null;
        }
      }
    }

    // A PR outside the capped search window may still belong to an assignment.
    if (assigned.size && authors.total_count > authors.items.length) {
      const { data, error } = await admin.from("contributions")
        .select("issue_url,pr_url").eq("user_id", user.id).not("pr_url", "is", null)
        .in("issue_url", contributions.filter(c => c.is_assigned).map(c => c.issue_url));
      if (error) throw error;
      const previous = new Map(data.map((c: any) => [c.issue_url, c.pr_url]));
      const observed = new Set<unknown>(pullRequests.map((pr: any) => pr.html_url));
      for (let i = contributions.length - 1; i >= 0; i--) {
        const prior = previous.get(contributions[i].issue_url);
        if (prior && !observed.has(prior)) contributions.splice(i, 1);
      }
    }

    // Only the authenticated Edge Function can write verified activity.
    if (contributions.length > 0) {
      const { error: upsertError } = await admin
        .from("contributions")
        .upsert(contributions, {
          onConflict: "user_id,github_repo_owner,github_repo_name,github_issue_number",
          ignoreDuplicates: false,
        });

      if (upsertError) throw upsertError;

      // Build badge evidence exclusively from the authenticated GitHub response.
      // Never promote user-editable contributions by reading them back from the DB.
      const evidence = contributions.map((item) => ({
        user_id: user.id,
        github_id: githubId,
        repo: `${item.github_repo_owner}/${item.github_repo_name}`.toLowerCase(),
        issue_number: item.github_issue_number,
        pr_number: item.pr_number ?? null,
        pr_status: item.pr_status ?? null,
        activity_at: item.pr_merged_at ?? item.pr_created_at ?? item.assigned_at,
      }));
      const { error: evidenceError } = await admin.from('badge_activity')
        .upsert(evidence, { onConflict: 'user_id,github_id,repo,issue_number' });
      if (evidenceError) throw evidenceError;
    }

    const attributedCount = new Set(contributions.filter(c => c.discovered_on_firstissue)
      .map(c => normalizeGitHubUrl(c.pr_url))).size;

    return new Response(JSON.stringify({ 
      success: true, 
      count: contributions.length,
      attributedCount,
      lastSynced: new Date().toISOString()
    }), { 
      headers: { ...corsHeaders, "Content-Type": "application/json" } 
    });

  } catch (error: any) {
    console.error("github-sync failed");
    return new Response(JSON.stringify({ success: false, error: error.message }), { 
      status: 500, headers: { ...getCorsHeaders(req), "Content-Type": "application/json" } 
    });
  }
}));
