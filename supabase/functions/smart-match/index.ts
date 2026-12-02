// Supabase Edge Function: Smart Match via xAI Grok
// Deploy: supabase functions deploy smart-match

import { serve } from "https://deno.land/std@0.177.0/http/server.ts";
import { getCorsHeaders } from "../_shared/cors.ts";
import { createUserClient, createAdminClient } from "../_shared/supabaseClient.ts";
import { isActiveSupporter, FREE_SMART_MATCH_RUNS } from "../_shared/supporter.ts";

// Both Supporters and free users (within their FREE_SMART_MATCH_RUNS allowance)
// receive the full ranked match queue (up to MAX_CANDIDATES issues).
const MAX_CANDIDATES = 20;

serve(async (req: Request) => {
  const corsHeaders = getCorsHeaders(req);
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    // ── Authenticate the caller and enforce Supporter-only access ──
    // Smart Match is a paid feature and calls a billed AI provider, so it must
    // be gated server-side rather than relying on the client UI.
    let userClient;
    try {
      userClient = createUserClient(req);
    } catch {
      return new Response(
        JSON.stringify({ error: "Missing Authorization header" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const { data: { user }, error: authError } = await userClient.auth.getUser();
    if (authError || !user) {
      return new Response(
        JSON.stringify({ error: "Unauthorized" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const admin = createAdminClient();
    const supporter = await isActiveSupporter(admin, user.id);

    const { userProfile, candidateIssues } = await req.json();

    if (!userProfile || !candidateIssues?.length) {
      return new Response(
        JSON.stringify({ error: "Missing userProfile or candidateIssues" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Meter free users: 2 full Smart Match runs total; Supporters are unlimited.
    let quotaInfo: { limited: boolean; used?: number; limit?: number; remaining?: number } = {
      limited: false,
    };
    let meteredFreeRun = false;

    if (!supporter) {
      const { data: quotaRows, error: quotaErr } = await admin.rpc(
        "consume_smart_match_quota",
        {
          p_user_id: user.id,
          p_limit: FREE_SMART_MATCH_RUNS,
        }
      );

      if (!quotaErr && Array.isArray(quotaRows) && quotaRows.length > 0) {
        const row = quotaRows[0];
        if (!row.allowed) {
          return new Response(
            JSON.stringify({
              error: `You have used all ${FREE_SMART_MATCH_RUNS} free full Smart Matches. Upgrade to Supporter for unlimited Smart Match runs.`,
              code: "SMART_MATCH_QUOTA_EXCEEDED",
              quota: {
                limited: true,
                used: row.used ?? FREE_SMART_MATCH_RUNS,
                limit: row.run_limit ?? FREE_SMART_MATCH_RUNS,
                remaining: 0,
              },
            }),
            { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }
        meteredFreeRun = true;
        const used = Number(row.used ?? 1);
        const limit = Number(row.run_limit ?? FREE_SMART_MATCH_RUNS);
        quotaInfo = {
          limited: true,
          used,
          limit,
          remaining: Math.max(0, limit - used),
        };
      } else if (quotaErr) {
        console.warn("[SmartMatch] Quota RPC unavailable (pre-migration?):", quotaErr.message);
      }
    }

    const refundIfMetered = async () => {
      if (!meteredFreeRun) return;
      try {
        await admin.rpc("refund_smart_match_quota", { p_user_id: user.id });
      } catch (refundErr) {
        console.warn("[SmartMatch] Failed to refund free quota:", refundErr);
      }
    };

    // Score the full candidate pool (up to 20) for both Supporters and free full runs.
    const scoredCandidates = candidateIssues.slice(0, MAX_CANDIDATES);

    const XAI_API_KEY = Deno.env.get("XAI_API_KEY");
    if (!XAI_API_KEY) {
      await refundIfMetered();
      return new Response(
        JSON.stringify({ error: "xAI API key not configured" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Build the AI prompt
    const systemPrompt = `You are an expert developer-issue matchmaker for open source contributions.

Given a developer's profile (including their self-declared tech stack) and a list of open GitHub issues, score each issue from 0.0 to 1.0 on how well it matches the developer.

Scoring criteria (in order of importance):
1. **Stated Goal & Tech Stack Alignment** (highest weight): Match the developer's confirmed stack, desired work types (e.g., bug fixes, UI/frontend, documentation, tests, small features), and frameworks from their GitHub repos. Framework and goal match matter most.
2. **Time Budget & Difficulty Fit**: Respect their stated time budget (Quick win <2h = tightly scoped/docs/tests/small fix; A weekend = medium bug fix or small feature; Something deeper = larger feature or architecture) alongside their experience level.
3. **Repo Quality & Merge Speed**: Prefer active repos with 10+ stars and responsive maintainers. If the developer enabled "Prioritize fast-merging maintainers", heavily reward repos with strong merge rates and quick turnaround.
4. **Issue Quality**: Prefer issues with clear, detailed descriptions over vague one-liners. Issues with 0 comments and poor descriptions should score lower.
5. **Uniqueness**: If multiple issues are nearly identical tasks (e.g., "Create X Theme: Y Section"), they should NOT all get the same high score. Give the BEST one a high score and progressively lower scores to the rest. Developers want variety.

CRITICAL RULES:
- Do NOT give the same score to multiple similar issues. Differentiate them.
- Scores should span a wide range (use the full 0.0 to 1.0 scale).
- Every reason must be specific to the issue AND connect the user's GitHub history or stated goal (e.g. "Matches your React/Tailwind repos and fits a quick UI fix in a fast-merging repo").

Return ONLY valid JSON, no markdown, no explanation. Format:
{
  "matches": [
    {"issueId": <number>, "matchScore": <0.0-1.0>, "reason": "<1 specific sentence>"}
  ]
}

Sort by matchScore descending. Include ALL issues from the input.`;

    // Build tech stack display
    const techStackDisplay = userProfile.techStack && userProfile.techStack.length > 0
      ? `- Declared Tech Stack: ${userProfile.techStack.join(", ")}`
      : "";
    
    const frameworksDisplay = userProfile.detectedFrameworks && userProfile.detectedFrameworks.length > 0
      ? `- Manifest & Topic Frameworks: ${userProfile.detectedFrameworks.join(", ")}`
      : "";

    const externalPrDisplay = typeof userProfile.externalPRCount === "number"
      ? `- External Open-Source PR Contributions (12mo): ${userProfile.externalPRCount} (total PRs: ${userProfile.totalPRCount ?? userProfile.externalPRCount})`
      : "";

    const prefs = userProfile.preferences || null;
    const confirmedStackDisplay = prefs?.stack?.length
      ? `- Confirmed Target Stack: ${prefs.stack.join(", ")}`
      : "";
    const workTypesDisplay = prefs?.workTypes?.length
      ? `- Desired Work Types: ${prefs.workTypes.join(", ")}`
      : "";
    const timeBudgetDisplay = prefs?.timeBudget
      ? `- Time Budget: ${prefs.timeBudget === "quick" ? "Quick win (< 2 hours)" : prefs.timeBudget === "weekend" ? "A weekend" : "Something deeper"}`
      : "";
    const fastMergeDisplay = prefs?.fastMergeOnly
      ? `- Maintainer Preference: Prioritize maintainers who merge PRs quickly`
      : "";

    const userPrompt = `## Developer Profile
- Username: ${userProfile.username}
- Top Languages: ${userProfile.topLanguages.map((l: any) => `${l.language} (${l.repoCount} repos)`).join(", ")}
${confirmedStackDisplay}
${workTypesDisplay}
${timeBudgetDisplay}
${fastMergeDisplay}
${techStackDisplay}
${frameworksDisplay}
${externalPrDisplay}
- Topics: ${(userProfile.topics || []).join(", ") || "none detected"}
- Experience Level: ${userProfile.experienceLevel}
- Total Repos: ${userProfile.repoCount}
- Total Stars: ${userProfile.totalStars}

## Pre-Ranked Candidate Issues (score each one and explain specifically why it fits)
${scoredCandidates.map((issue: any, i: number) => {
  const stars = issue.repo_stars != null ? `Stars:${issue.repo_stars}` : '';
  const health = issue.repo_health?.health_summary ? `Health:${issue.repo_health.health_summary}` : '';
  const age = issue.created_days_ago != null ? `${issue.created_days_ago}d old` : '';
  const comments = issue.comments != null ? `${issue.comments} comments` : '';
  const taskType = issue.taskType ? `Type:${issue.taskType}` : '';
  const preFit = issue.preScore != null ? `PreScore:${issue.preScore}/100` : '';
  const meta = [stars, health, taskType, preFit, age, comments].filter(Boolean).join(', ');
  const summaryText = (issue.cleanSummary || issue.body || "no description").substring(0, 260);
  return `${i + 1}. [ID: ${issue.id}] "${issue.title}" in ${issue.repo} (${meta}) | Labels: ${(issue.labels || []).join(", ")} | ${summaryText}`;
}).join("\n")}`;

    console.log("[SmartMatch] Sending", scoredCandidates.length, "issues to AI (supporter:", supporter, ")");
    console.log("[SmartMatch] User tech stack:", userProfile.techStack || "not set");

    // Call xAI
    const aiResponse = await fetch("https://api.x.ai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${XAI_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "grok-4.3",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
        temperature: 0.3,
        max_tokens: 3000,
      }),
    });

    if (!aiResponse.ok) {
      await refundIfMetered();
      const errorText = await aiResponse.text();
      console.error("xAI error status:", aiResponse.status, "body:", errorText);
      return new Response(
        JSON.stringify({ error: "AI matching failed", details: errorText, status: aiResponse.status }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const aiData = await aiResponse.json();
    const content = aiData.choices?.[0]?.message?.content;

    console.log("AI raw response length:", content?.length);

    if (!content) {
      await refundIfMetered();
      return new Response(
        JSON.stringify({ error: "No AI response content" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Parse the AI response
    let parsed;
    try {
      // Handle potential markdown code blocks in response
      const cleaned = content.replace(/```json\n?/g, "").replace(/```\n?/g, "").trim();
      parsed = JSON.parse(cleaned);
    } catch (e) {
      await refundIfMetered();
      console.error("Failed to parse AI response:", content);
      return new Response(
        JSON.stringify({ error: "Failed to parse AI response", raw: content }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Normalize and blend AI score with deterministic preMatchScore when supplied
    const candidatePreScoreMap = new Map<string, number>();
    for (const c of scoredCandidates) {
      if (typeof c?.preMatchScore === "number") {
        candidatePreScoreMap.set(String(c.id), c.preMatchScore);
      }
    }

    if (parsed.matches && Array.isArray(parsed.matches)) {
      parsed.matches = parsed.matches.map((m: any) => {
        const aiScore = Math.max(0, Math.min(1, parseFloat(m.matchScore) || 0));
        const preScore = candidatePreScoreMap.get(String(m.issueId));
        const blendedScore =
          typeof preScore === "number"
            ? Number(Math.max(0.05, Math.min(0.99, aiScore * 0.65 + preScore * 0.35)).toFixed(2))
            : aiScore;
        return {
          ...m,
          issueId: Number(m.issueId) || m.issueId,
          matchScore: blendedScore,
        };
      });
    }

    console.log("Parsed matches count:", parsed.matches?.length);
    if (parsed.matches?.length > 0) {
      console.log("Score range:",
        Math.min(...parsed.matches.map((m: any) => m.matchScore)),
        "to",
        Math.max(...parsed.matches.map((m: any) => m.matchScore))
      );
    }

    // Return the full ranked list (no 2-issue truncation) along with free-tier run quota
    if (Array.isArray(parsed.matches)) {
      parsed.matches = [...parsed.matches].sort((a: any, b: any) => b.matchScore - a.matchScore);
      parsed.totalAvailable = parsed.matches.length;
    }
    parsed.limited = false;
    parsed.quota = quotaInfo;

    return new Response(
      JSON.stringify(parsed),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error) {
    console.error("Smart match error:", error);
    return new Response(
      JSON.stringify({ error: error.message }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
