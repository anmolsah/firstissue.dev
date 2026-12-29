// Only fixed operation labels and numeric timings cross this boundary. The
// wrapper neither clones request bodies nor consumes a streaming response.
type Service = "github-data" | "github-sync" | "smart-match" | "kb-query";
type Metrics = {
  action?: unknown;
  cache?: "hit" | "stale" | "miss" | "bypass" | "joined";
  fallback?: boolean;
  upstreamStatus?: number;
};
const operations = new Set([
  "exploreSearch", "trending", "extractProfile", "fetchIssues", "exactIssue",
  "contributionStats", "parseNaturalQuery", "issues", "startups", "guidance",
]);
const slowMs = { "github-data": 1500, "github-sync": 10000, "smart-match": 8000, "kb-query": 3000 };

export function monitorEdge(service: Service,
  handle: (req: Request, metrics: Metrics) => Promise<Response>, sampleRate = 0.1) {
  return async (req: Request) => {
    const metrics: Metrics = {};
    if (req.method === "OPTIONS") return handle(req, metrics);
    const start = performance.now();
    const sampled = Math.random() < sampleRate;
    let status = 500;
    try {
      const response = await handle(req, metrics);
      status = response.status;
      return response;
    } finally {
      const readyMs = Math.round(performance.now() - start);
      const { action, cache, fallback, upstreamStatus } = metrics;
      const slow = readyMs >= (cache === "hit" ? 300 : slowMs[service]);
      if (sampled || slow || status >= 400 || fallback || (upstreamStatus ?? 0) >= 400) {
        try {
          console.info(JSON.stringify({
            event: "edge_request_v1", service, status, sampled, readyMs, slow,
            operation: typeof action === "string" && operations.has(action) ? action : service,
            cache, fallback, upstreamStatus,
          }));
        } catch { /* A logging outage must not affect the response. */ }
      }
    }
  };
}
