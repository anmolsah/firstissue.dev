import { supabase } from '../lib/supabase';
import {
  rankCandidatesForUser,
  buildDeterministicMatchResults,
} from '../utils/smartMatchRanker';
import { fetchUserAffinitySignals } from './userSignals';

/**
 * Smart Match Service
 * Extracts developer profile, pre-ranks candidates using deterministic stack +
 * repo_health + clarity + claim-risk scoring, then calls xAI Grok for final tie-breaking & reasoning.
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

export async function extractUserProfile(username, token) {
  try {
    const { data, error } = await supabase.functions.invoke('github-data', {
      body: { action: 'extractProfile', username, token }
    });

    if (error) throw error;
    if (data?.error) throw new Error(data.error);

    return data?.profile || null;
  } catch (error) {
    console.error('Error extracting user profile:', error);
    return null;
  }
}

export async function fetchCandidateIssues(languages, token, preferredLabels, forceRefresh = false) {
  try {
    const { data, error } = await supabase.functions.invoke('github-data', {
      body: { action: 'fetchIssues', languages, token, preferredLabels, forceRefresh }
    });

    if (error) throw error;
    if (data?.error) throw new Error(data.error);

    return {
      issues: data?.issues || [],
      widened: Boolean(data?.widened),
    };
  } catch (error) {
    console.error('Error fetching candidate issues:', error);
    return { issues: [], widened: false };
  }
}

/**
 * Fetches open beginner issues indexed in public.indexed_issues (community_projects
 * and trusted_repos) so community-submitted repos participate in Smart Match ranking.
 */
export async function fetchIndexedCandidateIssues(
  topLanguages = [],
  techStack = [],
  preferredLabels = []
) {
  try {
    const { data, error } = await supabase
      .from('indexed_issues')
      .select('*')
      .eq('is_open', true)
      .order('updated_at_upstream', { ascending: false })
      .limit(60);

    if (error || !Array.isArray(data) || data.length === 0) return [];

    const preferredLangs = new Set(
      [
        ...(Array.isArray(topLanguages) ? topLanguages.map((l) => l?.language || l) : []),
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

    const mapped = data.map((row) => {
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

    // Prioritize issues matching selected labels, user's languages/stack, and community repos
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
      try {
        if (error.context?.body) {
          const reader = error.context.body.getReader();
          const { value } = await reader.read();
          const bodyText = new TextDecoder().decode(value);
          const bodyJson = JSON.parse(bodyText);
          details = bodyJson.details || bodyJson.error || details;
        }
      } catch { /* ignore parse errors */ }
      console.error('Smart Match edge function error:', details);
      throw new Error(`AI matching failed: ${details}`);
    }
    if (data?.error) throw new Error(data.error);

    return {
      matches: data?.matches || [],
      limited: !!data?.limited,
      totalAvailable: data?.totalAvailable ?? null,
      failed: false,
    };
  } catch (error) {
    console.error('Error getting AI matches:', error);
    return { matches: [], limited: false, totalAvailable: null, failed: true };
  }
}

export async function runSmartMatch(
  username,
  token,
  supabaseUrl,
  { userId, preferredLabels, isSupporter = false, forceRefresh = false } = {}
) {
  // Step 1: Extract user profile from GitHub (languages + manifest frameworks + external PRs)
  const userProfile = await extractUserProfile(username, token);
  if (!userProfile) throw new Error('Could not analyze GitHub profile');

  // Step 2: Fetch user's declared tech stack + learned affinity signals in parallel
  const [techStack, signalsResult] = await Promise.all([
    userId ? fetchUserTechStack(userId) : Promise.resolve([]),
    fetchUserAffinitySignals(userId),
  ]);
  userProfile.techStack = techStack;
  userProfile.affinity = signalsResult?.affinityProfile || null;

  // Step 3: Fetch live GitHub candidates + indexed community/trusted issues in parallel
  const [liveResult, indexedCandidates] = await Promise.all([
    fetchCandidateIssues(userProfile.topLanguages, token, preferredLabels, forceRefresh),
    fetchIndexedCandidateIssues(userProfile.topLanguages, userProfile.techStack, preferredLabels),
  ]);
  const liveCandidates = liveResult.issues || [];
  const widened = Boolean(liveResult.widened);

  const seenUrls = new Set();
  const rawCandidates = [];
  for (const item of [...liveCandidates, ...indexedCandidates]) {
    const key = String(item?.url || item?.html_url || item?.id || '').toLowerCase();
    if (!key || seenUrls.has(key)) continue;
    seenUrls.add(key);
    rawCandidates.push(item);
  }
  if (rawCandidates.length === 0) throw new Error('No candidate issues found');

  const enrichedCandidates = await attachSupabaseRepoHealth(rawCandidates);

  // Step 4: Per-user deterministic pre-AI ranking (stack + repo health + clarity + claim risk + affinity + diversity)
  const preRankedCandidates = rankCandidatesForUser(enrichedCandidates, userProfile, {
    maxCandidates: 20,
    affinityProfile: userProfile.affinity,
  });
  if (preRankedCandidates.length === 0) throw new Error('No candidate issues found');

  // Step 5: Send only the top 20 pre-ranked candidates to xAI Grok for explanation & final ordering
  const { matches, limited, totalAvailable, failed } = await getAIMatchedIssues(
    userProfile,
    preRankedCandidates
  );

  // Resilient deterministic fallback when AI service is unavailable
  if (failed || matches.length === 0) {
    const previewLimit = isSupporter ? null : 2;
    const fallbackIssues = buildDeterministicMatchResults(preRankedCandidates, previewLimit);
    return {
      issues: fallbackIssues,
      userProfile,
      generatedAt: new Date().toISOString(),
      limited: !isSupporter && preRankedCandidates.length > fallbackIssues.length,
      totalAvailable: preRankedCandidates.length,
      fallbackUsed: true,
      widened,
    };
  }

  // Step 6: Merge AI scores and explanations back into pre-ranked issues
  const matchMap = new Map(matches.map((m) => [String(m.issueId), m]));

  let rankedIssues = preRankedCandidates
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

  if (limited) {
    rankedIssues = rankedIssues.filter((issue) => issue.isAIRanked);
  }

  return {
    issues: rankedIssues,
    userProfile,
    generatedAt: new Date().toISOString(),
    limited,
    totalAvailable,
    fallbackUsed: false,
    widened,
  };
}
