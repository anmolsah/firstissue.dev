// Only GitHub-confirmed closing links qualify. A mention in a PR title, a
// repository click or another issue in the same repository is insufficient.
export interface DiscoverySignal {
  issue_url: string;
  created_at: string;
  via: "click" | "bookmark";
  source?: string | null;
}

interface PullRequest {
  node_id: string;
  html_url: string;
  created_at: string;
}

export function normalizeGitHubUrl(url?: string | null): string {
  if (typeof url !== "string") return "";
  const match = url.trim().match(/^https:\/\/github\.com\/([\w-]+)\/([\w.-]+)\/(issues|pull)\/([1-9]\d*)\/?(?:[?#].*)?$/i);
  if (!match || /^\.{1,2}$/.test(match[2])) return "";
  return `https://github.com/${match[1]}/${match[2]}/${match[3]}/${match[4]}`.toLowerCase();
}

function issueUrl(url?: string | null) {
  const normalized = normalizeGitHubUrl(url);
  return /\/issues\/\d+$/.test(normalized) ? normalized : "";
}

// REST search results include the GraphQL node ID. Batch the lookups and
// verify both the node and canonical PR URL before accepting the linked issues.
export async function linkedIssuesByPR(prs: PullRequest[], token?: string) {
  const links = new Map<string, string[]>();
  if (!token) return links;
  const expected = new Map(prs.filter(pr => pr.node_id)
    .map(pr => [pr.node_id, normalizeGitHubUrl(pr.html_url)]));
  const ids = [...expected.keys()];
  const query = `query ClosingIssues($ids: [ID!]!, $after: String) {
    nodes(ids: $ids) {
      ... on PullRequest { id url closingIssuesReferences(first: 100, after: $after) { pageInfo { hasNextPage endCursor } nodes { url } } }
    }
  }`;
  async function fetchPage(batch: string[], after?: string) {
    const response = await fetch("https://api.github.com/graphql", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ query, variables: { ids: batch, after } }),
    });
    if (!response.ok) throw new Error("GitHub lookup unavailable");
    const payload = await response.json();
    if (payload.errors?.length || !Array.isArray(payload.data?.nodes)) throw new Error("Missing PR nodes");
    return payload.data.nodes;
  }
  for (let start = 0; start < ids.length; start += 25) {
    const batch = ids.slice(start, start + 25);
    try {
      for (const first of await fetchPage(batch)) {
        if (!first || !batch.includes(first.id)) continue;
        let node = first;
        const targets = new Set<string>();
        const seen = new Set<string>();
        while (node) {
          const url = normalizeGitHubUrl(node.url);
          const page = node.closingIssuesReferences;
          if (node.id !== first.id || !/\/pull\/\d+$/.test(url) ||
              expected.get(node.id) !== url || !Array.isArray(page?.nodes) ||
              typeof page.pageInfo?.hasNextPage !== "boolean") break;
          for (const issue of page.nodes) {
            if (!normalizeGitHubUrl(issue?.url)) throw new Error("Incomplete issue reference");
            const target = issueUrl(issue.url);
            if (target) targets.add(target);
          }
          if (!page.pageInfo.hasNextPage) {
            links.set(node.id, [...targets]);
            break;
          }
          const cursor = page.pageInfo.endCursor;
          if (!cursor || seen.has(cursor)) break;
          seen.add(cursor);
          [node] = await fetchPage([first.id], cursor);
        }
      }
    } catch {
      console.warn("Could not confirm linked issues for a batch of pull requests.");
    }
  }
  return links;
}

export async function loadUserDiscoverySignals(client: any, userId: string): Promise<DiscoverySignal[]> {
  async function read(via: DiscoverySignal["via"]) {
    const clicks = via === "click";
    const signals: DiscoverySignal[] = [];
    const size = 500;
    for (let offset = 0; ; offset += size) {
      const { data, error } = await client.from(clicks ? "issue_click_events" : "bookmarks")
        .select(clicks ? "issue_url, source, action, created_at" : "issue_url, created_at")
        .eq("user_id", userId)
        .order("created_at").order(clicks ? "id" : "issue_url").range(offset, offset + size - 1);
      if (error) throw error;
      if (!Array.isArray(data)) throw new Error("Incomplete discovery history. Please retry.");
      for (const row of data) {
        if (clicks && !["title_click", "title_link", "view_issue", "external_link", "similar_issue_click"].includes(row.action)) continue;
        const url = issueUrl(row.issue_url);
        if (url && row.created_at) signals.push({
          issue_url: url, created_at: row.created_at, via, source: row.source,
        });
      }
      if (data.length < size) return signals;
    }
  }
  // Missing history is unknown, never proof of no prior discovery.
  const [clicks, bookmarks] = await Promise.all([read("click"), read("bookmark")]);
  return clicks.concat(bookmarks);
}

export function resolveFirstIssueAttribution(signals: DiscoverySignal[], links: string[], createdAt?: string) {
  const opened = Date.parse(createdAt || "");
  const targets = new Set(links.map(issueUrl).filter(Boolean));
  let first: DiscoverySignal | undefined;
  let earliest = opened;
  for (const signal of signals) {
    const at = Date.parse(signal.created_at);
    if (at < earliest && targets.has(issueUrl(signal.issue_url))) {
      earliest = at;
      first = signal;
    }
  }
  return {
    discovered_on_firstissue: Boolean(first),
    attributed_issue_url: first ? issueUrl(first.issue_url) : null,
    attributed_via: first?.via === "click" && first.source === "smart_match"
      ? "smart_match_click" : first?.via ?? null,
    discovered_at: first?.created_at ?? null,
  };
}
