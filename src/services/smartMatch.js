import { waitForGitHubConnection } from './sessionObserver';
import { checkSearchResponse } from '../utils/searchBackoff';
import { supabase } from '../lib/supabase';
import {
  rankCandidatesForUser,
  buildDeterministicMatchResults,
} from '../utils/smartMatchRanker';
import {
  mapPreferencesToSearchLabels,
  mapStackToGitHubLanguages,
  normalizeSmartMatchPreferences,
} from '../utils/smartMatchPreferences';
import { fetchUserAffinitySignals } from './userSignals';

const LOCAL_PREFS_KEY = 'firstissue_smart_match_prefs_v1';

function preferenceKey(userId) {
  return userId ? `${LOCAL_PREFS_KEY}:${userId}` : LOCAL_PREFS_KEY;
}

function getLocalPreferences(userId) {
  try {
    const raw = localStorage.getItem(preferenceKey(userId));
    if (!raw) return null;
    return normalizeSmartMatchPreferences(JSON.parse(raw));
  } catch {
    return null;
  }
}

function setLocalPreferences(userId, prefs) {
  try {
    if (prefs) {
      localStorage.setItem(preferenceKey(userId), JSON.stringify(prefs));
    }
  } catch {
    // ignore storage quota errors
  }
}

/**
 * Fetches saved Smart Match preferences from `profiles.smart_match_preferences`,
 * with graceful fallback to localStorage if unauthenticated or pre-migration.
 */
export async function fetchSmartMatchPreferences(userId) {
  if (!userId) return getLocalPreferences();

  try {
    const { data, error } = await supabase
      .from('profiles')
      .select('smart_match_preferences')
      .eq('id', userId)
      .single();

    if (error) {
      // Column may not exist prior to migration — fall back cleanly
      return getLocalPreferences(userId);
    }

    const normalized = normalizeSmartMatchPreferences(data?.smart_match_preferences);
    if (normalized) {
      setLocalPreferences(userId, normalized);
      return normalized;
    }
    return null;
  } catch {
    return getLocalPreferences(userId);
  }
}

/**
 * Saves Smart Match preferences to `profiles.smart_match_preferences` (JSONB)
 * and mirrors them to localStorage for instant resilience.
 */
export async function saveSmartMatchPreferences(userId, rawPreferences) {
  const normalized = normalizeSmartMatchPreferences({
    ...rawPreferences,
    updatedAt: new Date().toISOString(),
  });
  if (!normalized) throw new Error('Select at least one technology in your stack');

  setLocalPreferences(userId, normalized);

  if (userId) {
    try {
      const { error } = await supabase
        .from('profiles')
        .update({ smart_match_preferences: normalized })
        .eq('id', userId);

      if (error && import.meta.env.DEV) {
        console.warn('[smartMatch] Could not persist preferences to DB:', error.message);
      }
    } catch {
      // Tolerate pre-migration environments while local copy persists
    }
  }

  return normalized;
}

/**
 * Smart Match Service
 * Extracts developer profile, queries indexed_issues first + live GitHub search using
 * confirmed intent, pre-ranks candidates using deterministic stack + goal + time +
 * repo_health + clarity + claim-risk scoring, then calls xAI Grok for final ranking & reasoning.
 */

export async function fetchUserTechStack(userId) {
  try {
    const { data, error } = await supabase
      .from('profiles')
      .select('tech_stack')
      .eq('id', userId)
      .single();

    if (error) throw error;
    return data?.tech_stack || [];
  } catch (error) {
    console.error('Error fetching tech stack:', error);
    return [];
  }
}

export async function extractUserProfile(username) {
  try {
    await waitForGitHubConnection();
    const { data, error } = await supabase.functions.invoke('github-data', {
      body: { action: 'extractProfile', username }
    });

    await checkSearchResponse(error?.context);
    if (error) throw error;
    if (data?.error) throw new Error(data.error);

    return data?.profile || null;
  } catch (error) {
    if (!error.authRequired) console.warn('GitHub profile unavailable.');
    return null;
  }
}

export async function fetchCandidateIssues(languages, preferredLabels, forceRefresh = false) {
  try {
    await waitForGitHubConnection();
    const { data, error } = await supabase.functions.invoke('github-data', {
      body: { action: 'fetchIssues', languages, preferredLabels, forceRefresh }
    });

    await checkSearchResponse(error?.context);
    if (error) throw error;
    if (data?.error || !Array.isArray(data?.issues)) throw new Error(data?.error || "Invalid issue response");

    return {
      issues: data.issues,
      widened: Boolean(data?.widened),
    };
  } catch (error) {
    const message = error.authRequired || error.retryAt ? error.message : null;
    return { issues: [], widened: false, unavailable: true, message };
  }
}

/**
 * Fetches open beginner issues from `public.indexed_issues` FIRST, filtering by
 * confirmed languages in SQL when available, and widening if the filtered slice is thin.
 */
export async function fetchIndexedCandidateIssues(
  targetLanguages = [],
  techStack = [],
  preferredLabels = []
) {
  try {
    const langStrings = Array.from(
      new Set(
        (Array.isArray(targetLanguages) ? targetLanguages : [])
          .map((l) => String(typeof l === 'string' ? l : l?.language || '').trim())
          .filter((l) => /^[a-zA-Z0-9+#.\- ]+$/.test(l))
      )
    ).slice(0, 3);

    let rows = [];

    // 1. SQL-filtered query by target languages (fast, uses idx_indexed_issues_language)
    if (langStrings.length > 0) {
      const orFilter = langStrings.map((lang) => `language.ilike.${lang}`).join(',');
      const { data: filteredData, error: filteredErr } = await supabase
        .from('indexed_issues')
        .select('*')
        .eq('is_open', true)
        .or(orFilter)
        .order('updated_at_upstream', { ascending: false })
        .limit(45);

      if (!filteredErr && Array.isArray(filteredData)) {
        rows = filteredData;
      }
    }

    // 2. If SQL-filtered pool is thin (< 15), top up with latest open indexed issues
    if (rows.length < 15) {
      const { data: broadData, error: broadErr } = await supabase
        .from('indexed_issues')
        .select('*')
        .eq('is_open', true)
        .order('updated_at_upstream', { ascending: false })
        .limit(45);

      if (!broadErr && Array.isArray(broadData)) {
        const seen = new Set(rows.map((r) => r.issue_url));
        for (const r of broadData) {
          if (!seen.has(r.issue_url)) {
            seen.add(r.issue_url);
            rows.push(r);
          }
        }
      }
    }

    if (rows.length === 0) return [];

    const preferredLangs = new Set(
      [
        ...langStrings,
        ...(Array.isArray(techStack) ? techStack : []),
      ]
        .filter(Boolean)
        .map((s) => String(s).trim().toLowerCase())
    );
    const wantedLabels = new Set(
      (Array.isArray(preferredLabels) ? preferredLabels : [])
        .filter(Boolean)
        .map((s) => String(s).trim().toLowerCase())
    );

    const mapped = rows.map((row) => {
      const numericId = Number(row.external_id);
      const labelNames = Array.isArray(row.labels)
        ? row.labels
            .map((l) => (typeof l === 'string' ? l : l?.name || ''))
            .filter(Boolean)
        : [];
      return {
        id: Number.isFinite(numericId) && numericId > 0 ? numericId : row.id,
        number: row.issue_number,
        title: row.title,
        body: row.body || '',
        url: row.issue_url,
        html_url: row.issue_url,
        repo: row.repo_full_name,
        repository_url: `https://api.github.com/repos/${row.repo_full_name}`,
        language: row.language || null,
        labels: labelNames,
        comments: Number(row.comments_count) || 0,
        created_at: row.created_at_upstream,
        updated_at: row.updated_at_upstream,
        author_association: row.author_association || 'NONE',
        reactions: { total_count: Number(row.reactions_count) || 0 },
        repo_stars: typeof row.repo_stars === 'number' ? row.repo_stars : null,
        repo_pushed_at: row.repo_pushed_at || null,
        repo_archived: false,
        _source_type: row.source_type,
        _from_community_index: row.source_type === 'community',
      };
    });

    // Prioritize issues matching selected labels, target languages/stack, and community repos
    return mapped.sort((a, b) => {
      const aLabel = a.labels.some((l) => wantedLabels.has(l.toLowerCase())) ? 3 : 0;
      const bLabel = b.labels.some((l) => wantedLabels.has(l.toLowerCase())) ? 3 : 0;
      const aLang = a.language && preferredLangs.has(a.language.toLowerCase()) ? 2 : 0;
      const bLang = b.language && preferredLangs.has(b.language.toLowerCase()) ? 2 : 0;
      const aComm = a._from_community_index ? 1 : 0;
      const bComm = b._from_community_index ? 1 : 0;
      return bLabel + bLang + bComm - (aLabel + aLang + aComm);
    });
  } catch {
    return [];
  }
}

async function attachSupabaseRepoHealth(candidates) {
  const missingRepos = Array.from(
    new Set(
      candidates
        .filter((issue) => !issue.repo_health && issue.repo)
        .map((issue) => issue.repo)
    )
  );
  if (missingRepos.length === 0) return candidates;

  try {
    const { data, error } = await supabase
      .from('repo_health')
      .select('*')
      .in('repo_full_name', missingRepos);

    if (error || !Array.isArray(data) || data.length === 0) return candidates;
    const healthMap = new Map(data.map((row) => [row.repo_full_name, row]));

    return candidates.map((issue) => {
      const health = healthMap.get(issue.repo);
      if (!health) return issue;
      return {
        ...issue,
        repo_stars: issue.repo_stars ?? health.stars ?? null,
        repo_pushed_at: issue.repo_pushed_at ?? health.last_pushed_at ?? null,
        repo_archived: issue.repo_archived ?? Boolean(health.is_archived),
        repo_health: health,
      };
    });
  } catch {
    return candidates;
  }
}

export async function getAIMatchedIssues(userProfile, candidateIssues) {
  try {
    const { data, error } = await supabase.functions.invoke('smart-match', {
      body: {
        userProfile,
        candidateIssues,
      }
    });

    if (error) {
      let details = error.message || 'Unknown error';
      let bodyJson = null;
      try {
        if (error.context?.json) {
          bodyJson = await error.context.json();
          details = bodyJson.details || bodyJson.error || details;
        }
      } catch { /* ignore parse errors */ }

      if (bodyJson?.code === 'SMART_MATCH_QUOTA_EXCEEDED') {
        return {
          matches: [],
          limited: false,
          totalAvailable: null,
          quota: bodyJson?.quota || { limited: true, remaining: 0 },
          quotaExceeded: true,
          errorMessage: bodyJson?.error || 'You have used all 2 free full Smart Matches. Upgrade to Supporter for unlimited runs.',
          failed: true,
        };
      }

      if ([401, 403, 429].includes(error.context?.status)) {
        return { blocked: true, errorMessage: error.context.status === 429
          ? 'Smart Match is temporarily rate limited. Please try again shortly.'
          : 'Please sign in again to run Smart Match.' };
      }
      console.error('Smart Match edge function error:', details);
      throw new Error(`AI matching failed: ${details}`);
    }
    if (data?.code === 'SMART_MATCH_QUOTA_EXCEEDED') {
      return {
        matches: [],
        limited: false,
        totalAvailable: null,
        quota: data.quota || { limited: true, remaining: 0 },
        quotaExceeded: true,
        errorMessage: data.error || 'You have used all 2 free full Smart Matches. Upgrade to Supporter for unlimited runs.',
        failed: true,
      };
    }
    if (data?.error) throw new Error(data.error);

    return {
      matches: data?.matches || [],
      limited: !!data?.limited,
      totalAvailable: data?.totalAvailable ?? null,
      quota: data?.quota || null,
      quotaExceeded: false,
      failed: false,
    };
  } catch (error) {
    console.error('Error getting AI matches:', error);
    return { matches: [], limited: false, totalAvailable: null, quota: null, quotaExceeded: false, failed: true };
  }
}

function generateRunId() {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
  } catch {
    // fallback below
  }
  return `sm_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export async function runSmartMatch(
  username,
  supabaseUrl,
  {
    userId,
    preferences = null,
    preferredLabels = null,
    forceRefresh = false,
    excludeUrls = [],
    prefetchedProfile = null,
  } = {}
) {
  const runId = generateRunId();

  // Step 1: Extract user profile from GitHub (or reuse already-detected profile from setup step)
  const userProfile = prefetchedProfile
    ? { ...prefetchedProfile }
    : await extractUserProfile(username) ?? { username, topLanguages: [], detectedFrameworks: [] };

  // Step 2: Fetch user's declared tech stack + learned affinity signals in parallel
  const [techStack, signalsResult] = await Promise.all([
    userId ? fetchUserTechStack(userId) : Promise.resolve([]),
    fetchUserAffinitySignals(userId),
  ]);
  userProfile.techStack = techStack;
  userProfile.affinity = signalsResult?.affinityProfile || null;
  userProfile.preferences = preferences || null;

  // Derive search languages & labels from stated intent (falling back to detected profile)
  const searchLanguages = preferences?.stack?.length
    ? mapStackToGitHubLanguages(preferences.stack, userProfile.topLanguages)
    : userProfile.topLanguages;
  const searchLabels = preferences?.workTypes?.length
    ? mapPreferencesToSearchLabels(preferences)
    : preferredLabels;

  // Fetch independently but keep indexed candidates first when merging.
  const [indexedCandidates, liveResult] = await Promise.all([
    fetchIndexedCandidateIssues(
      searchLanguages,
      preferences?.stack?.length ? preferences.stack : userProfile.techStack,
      searchLabels
    ),
    fetchCandidateIssues(searchLanguages, searchLabels, forceRefresh),
  ]);
  const liveCandidates = liveResult.issues || [];
  const widened = Boolean(liveResult.widened);

  const seenUrls = new Set();
  const rawCandidates = [];
  for (const item of [...indexedCandidates, ...liveCandidates]) {
    const key = String(item?.url || item?.html_url || item?.id || '').toLowerCase();
    if (!key || seenUrls.has(key)) continue;
    seenUrls.add(key);
    rawCandidates.push(item);
  }
  if (rawCandidates.length === 0 && liveResult.unavailable) {
    throw new Error(liveResult.message || 'Issue search is temporarily unavailable. Please retry.');
  }
  if (rawCandidates.length === 0) throw new Error('No candidate issues found');

  // On Re-analyze, exclude previously shown issues so users get fresh results
  // (only if enough fresh candidates remain so we never dead-end)
  const excludedSet = new Set(
    (Array.isArray(excludeUrls) ? excludeUrls : [])
      .filter(Boolean)
      .map((u) => String(u).toLowerCase())
  );
  let candidatePool = rawCandidates;
  if (forceRefresh && excludedSet.size > 0) {
    const freshOnly = rawCandidates.filter(
      (item) => !excludedSet.has(String(item?.url || item?.html_url || '').toLowerCase())
    );
    if (freshOnly.length >= 4) {
      candidatePool = freshOnly;
    }
  }

  const enrichedCandidates = await attachSupabaseRepoHealth(candidatePool);

  // Step 4: Per-user deterministic pre-AI ranking (stack + goal + time + fast-merge + repo health + clarity + claim risk + affinity + diversity)
  const preRankedCandidates = rankCandidatesForUser(enrichedCandidates, userProfile, {
    maxCandidates: 20,
    affinityProfile: userProfile.affinity,
  });
  if (preRankedCandidates.length === 0) throw new Error('No candidate issues found');

  // Step 5: Send only the top 20 pre-ranked candidates to xAI Grok for explanation & final ordering
  const { matches, limited, totalAvailable, quota, quotaExceeded, errorMessage, failed, blocked } =
    await getAIMatchedIssues(userProfile, preRankedCandidates);
  if (blocked) throw new Error(errorMessage);

  // Never bypass server-enforced free-tier quota with deterministic fallback
  if (quotaExceeded) {
    const err = new Error(
      errorMessage || 'You have used all 2 free full Smart Matches. Upgrade to Supporter for unlimited runs.'
    );
    err.quotaExceeded = true;
    err.quota = quota;
    throw err;
  }

  // Resilient deterministic fallback when AI service is temporarily unavailable
  if (failed || matches.length === 0) {
    const fallbackIssues = buildDeterministicMatchResults(preRankedCandidates, null);
    return {
      runId,
      issues: fallbackIssues,
      userProfile,
      generatedAt: new Date().toISOString(),
      limited: false,
      totalAvailable: preRankedCandidates.length,
      quota: quota || null,
      fallbackUsed: true,
      widened,
    };
  }

  // Step 6: Merge AI scores and explanations back into pre-ranked issues
  const matchMap = new Map(matches.map((m) => [String(m.issueId), m]));

  const rankedIssues = preRankedCandidates
    .map((issue) => {
      const match = matchMap.get(String(issue.id));
      return {
        ...issue,
        matchScore: match?.matchScore ?? issue.preMatchScore,
        matchReason:
          match?.reason ||
          (issue.preReasons?.length > 0
            ? issue.preReasons.join(' · ')
            : 'Matched on your repository stack'),
        isAIRanked: !!match,
      };
    })
    .sort((a, b) => b.matchScore - a.matchScore);

  return {
    runId,
    issues: rankedIssues,
    userProfile,
    generatedAt: new Date().toISOString(),
    limited: Boolean(limited),
    totalAvailable,
    quota: quota || null,
    fallbackUsed: false,
    widened,
  };
}
