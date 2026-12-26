// Keep public GitHub activity separate from FirstIssue's verified proofs.
export async function loadPublicStats(username, invoke, signal) {
  try {
    const { data, error } = await invoke("github-data", {
      body: { action: "contributionStats", username }, signal,
    });
    const stats = data?.stats;
    if (!error && ["all_time", "last_year"].includes(stats?.period) &&
        [stats.totalContributions, stats.totalCommits].every(n => Number.isSafeInteger(n) && n >= 0)) {
      return {
        ...stats,
        bio: typeof stats.bio === "string" ? stats.bio : "",
        source: stats.period === "all_time" ? "GitHub contribution calendar · All time"
          : "GitHub contribution calendar · Last 12 months",
      };
    }
  } catch {
    if (signal.aborted) return null;
  }

  // The events endpoint is a sample. A push may omit its commit list.
  const seen = new Set();
  let commits = 0;
  let missingCommits = false;
  let partial = false;
  for (let page = 1; page <= 3; page++) {
    if (signal.aborted) return null;
    try {
      const response = await fetch(
        `https://api.github.com/users/${encodeURIComponent(username)}/events/public?per_page=100&page=${page}`,
        { headers: { Accept: "application/vnd.github+json" }, signal }
      );
      if (!response.ok) throw new Error("Public events unavailable");
      const events = await response.json();
      if (!Array.isArray(events)) throw new Error("Invalid public events");
      for (const event of events) {
        if (!event?.id || !event.type || seen.has(event.id)) continue;
        seen.add(event.id);
        if (event.type !== "PushEvent") continue;
        const size = event.payload?.size;
        if (Number.isSafeInteger(size) && size >= 0) commits += size;
        else if (Array.isArray(event.payload?.commits)) commits += event.payload.commits.length;
        else missingCommits = true;
      }
      if (events.length < 100) break;
    } catch {
      partial = true;
      break;
    }
  }
  if (!seen.size) return { period: "unavailable", source: "GitHub contribution data unavailable" };
  return {
    period: "sample",
    source: "GitHub · Recent public events" + (partial ? " (partial sample)" : " (sample, up to 300 events)"),
    totalContributions: seen.size,
    totalCommits: missingCommits ? null : commits,
  };
}