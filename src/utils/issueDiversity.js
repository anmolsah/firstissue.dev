/**
 * Fair round-robin distribution & community-first merging helpers for ExplorePage.
 * Pure ES module compatible with Vite/browser runtime and Node.js test runner.
 */

function extractRepoKey(item) {
  if (item?.repo_full_name) return String(item.repo_full_name).toLowerCase();
  if (item?.repo) return String(item.repo).toLowerCase();
  if (item?.repository_url) {
    const parts = String(item.repository_url).split("/").slice(-2);
    if (parts.length === 2) return `${parts[0]}/${parts[1]}`.toLowerCase();
  }
  return String(item?.id || "unknown");
}

/**
 * Round-robin distributes ALL issues fairly across repositories without
 * cutting/dropping any issue from any repo:
 *   Round 1: repoA #1, repoB #1, repoC #1 ...
 *   Round 2: repoA #2, repoB #2, repoC #2 ...
 */
export function diversifyByRepo(issues = [], { limit = Infinity } = {}) {
  if (!Array.isArray(issues) || issues.length === 0) return [];
  const maxTotal = Number.isFinite(limit) ? Math.max(1, Number(limit)) : issues.length;

  const buckets = new Map();
  let maxBucketLen = 0;

  for (const item of issues) {
    const key = extractRepoKey(item);
    let list = buckets.get(key);
    if (!list) {
      list = [];
      buckets.set(key, list);
    }
    list.push(item);
    if (list.length > maxBucketLen) {
      maxBucketLen = list.length;
    }
  }

  const bucketLists = Array.from(buckets.values());
  const result = [];
  for (let round = 0; round < maxBucketLen && result.length < maxTotal; round++) {
    for (const list of bucketLists) {
      if (round < list.length && result.length < maxTotal) {
        result.push(list[round]);
      }
    }
  }
  return result;
}

/**
 * Places ALL community issues first (preserving their fair round-robin order),
 * followed by all unique live GitHub issues after community issues end.
 * Deduplicates by html_url and id so community badges always take precedence.
 */
export function mergeCommunityFirst(communityIssues = [], liveIssues = []) {
  const seenUrls = new Set();
  const seenIds = new Set();
  const merged = [];

  const appendUnique = (list) => {
    for (const item of Array.isArray(list) ? list : []) {
      if (!item) continue;
      const urlKey = item.html_url ? String(item.html_url).toLowerCase() : null;
      if ((urlKey && seenUrls.has(urlKey)) || (item.id != null && seenIds.has(item.id))) {
        continue;
      }
      if (urlKey) seenUrls.add(urlKey);
      if (item.id != null) seenIds.add(item.id);
      merged.push(item);
    }
  };

  appendUnique(communityIssues);
  appendUnique(liveIssues);
  return merged;
}
