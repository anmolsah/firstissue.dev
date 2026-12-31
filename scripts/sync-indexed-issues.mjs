import { readFileSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";

const BATCH_COUNT = 5;
const BATCH_SIZE = 5;
const TRANSIENT = new Set([408, 429, 502, 503, 504, 520, 521, 522, 523, 524]);

function isSyncResult(status, data) {
  // A structured 503 means the function ran but no repository succeeded.
  // The queue already advanced. Keep the previous whole-run success rule.
  if (status !== 200 && status !== 503) return false;
  const { reposAttempted, reposSynced, issuesIndexed, success } = data ?? {};
  return Number.isInteger(reposAttempted) && reposAttempted >= 0 && reposAttempted <= BATCH_SIZE &&
    Number.isInteger(reposSynced) && reposSynced >= 0 && reposSynced <= reposAttempted &&
    Number.isInteger(issuesIndexed) && issuesIndexed >= 0 &&
    success === (status === 200) && success === (reposSynced > 0);
}

async function invoke(url, key, payload, label, request, wait) {
  for (let attempt = 1; ; attempt++) {
    const started = Date.now();
    let response, data;
    try {
      response = await request(url, {
        method: "POST",
        redirect: "error",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(60_000),
      });
      data = await response.json();
    } catch {
      // A gateway can send HTML or drop the connection while reading the body.
      // Never log raw response bodies, URLs or request headers.
    }

    const status = response?.status;
    const ray = response?.headers.get("cf-ray");
    const detail = `${label}, attempt ${attempt}, ${status ? "HTTP " + status : "network failure"}` +
      ` after ${Date.now() - started}ms${ray ? ", CF-Ray " + ray : ""}`;

    if (isSyncResult(status, data)) {
      console.log(`${detail}: ${data.reposSynced}/${data.reposAttempted} repos, ${data.issuesIndexed} issues`,
        { prCommunityReposSynced: data.prCommunityReposSynced, totalOpenIndexedIssues: data.totalOpenIndexedIssues });
      for (const error of data.errors ?? []) {
        const message = String(error).slice(0, 160).replaceAll("%", "%25").replace(/[\r\n]/g, " ");
        console.warn(`::warning::${label} repository error: ${message}`);
      }
      return data;
    }
    const retryable = !response || TRANSIENT.has(status) || (status === 200 && data === undefined);
    if (attempt >= 3 || !retryable) {
      throw new Error(`${detail}. No valid sync result.`);
    }
    const retryAfter = Number(response?.headers.get("retry-after"));
    const seconds = Math.max(15 * 2 ** (attempt - 1), retryAfter || 0);
    if (seconds > 120) throw new Error(`${detail}. Retry-After exceeds the retry budget.`);
    console.warn(`::warning::${detail}. Retrying in ${seconds}s.`);
    await wait(seconds * 1000);
  }
}

export async function syncIndexedIssues({ baseUrl, key, projects, request = fetch, wait = sleep }) {
  if (!baseUrl || !key) throw new Error("Missing VITE_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY");
  if (!Array.isArray(projects)) throw new Error("Expected a community projects array");
  const url = new URL("/functions/v1/sync-indexed-issues", baseUrl);
  const totals = { reposAttempted: 0, reposSynced: 0, issuesIndexed: 0 };

  // Each call advances the existing oldest-first queue. Five slots preserve
  // the four community / one trusted split. Never fetch batches in parallel.
  for (let i = 0; i < BATCH_COUNT; i++) {
    const payload = {
      limit: BATCH_SIZE,
      maxIssuesPerRepo: 20,
      prCommunityRepos: projects.filter((_, index) => index % BATCH_COUNT === i),
    };
    const result = await invoke(url, key, payload, `Batch ${i + 1}/${BATCH_COUNT}`, request, wait);
    for (const field of Object.keys(totals)) totals[field] += result[field];
  }
  if (!totals.reposSynced) throw new Error("No repositories synced across all batches");
  return totals;
}

if (import.meta.main) {
  const projects = JSON.parse(readFileSync("data/community-projects.json", "utf8"));
  const totals = await syncIndexedIssues({
    baseUrl: process.env.VITE_SUPABASE_URL,
    key: process.env.SUPABASE_SERVICE_ROLE_KEY,
    projects,
  });
  console.log("Confirmed sync totals", totals);
}
