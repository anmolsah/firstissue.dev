// Offline concurrency simulation. Bundle the real handlers and their local
// helpers. Replace Deno, Supabase, logging and all HTTP at the boundary.
import process from "node:process";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { readFirstMateResponse } from "../src/services/firstMateResponse.js";

const repo = "https://github.com/example/project";
const issue = {
  id: 1, number: 12, html_url: repo + "/issues/12", title: "Fix sidebar",
  repository_url: "https://api.github.com/repos/example/project",
  labels: [{ name: "good first issue" }], state: "open", assignees: [], comments: 0,
  created_at: new Date().toISOString(), updated_at: new Date().toISOString(),
};
const pr = {
  node_id: "PR_A", html_url: repo + "/pull/99", number: 99, user: { id: 123 },
  title: "Fix sidebar", state: "closed", created_at: "2026-03-03T12:00:00Z",
  pull_request: { merged_at: "2026-03-05T12:00:00Z" },
};
const answer = "Check your branch before rebasing. Commit your changes first.";
const pending = new Set();
let settled = 0;
let throttledCalls = 0;
const errors = new Set();
const events = [];
function unexpected(message) {
  errors.add(message);
  throw Error(message);
}
function db(id) {
  return {
    auth: { getUser: async () => ({ data: { user: id ? {
      id, identities: [{ provider: "github", id: "123" }],
    } : null } }) },
    async rpc(name, args) {
      if (name === "reserve_ai_usage") {
        pending.add(args.p_request_id);
        return { data: { allowed: true, used: 1, daily_limit: args.p_limit } };
      }
      if (name === "finish_ai_usage") {
        if (!pending.delete(args.p_request_id) || !args.p_success) unexpected("bad settlement");
        settled++;
        return { data: 1 };
      }
      if (name.startsWith("match_")) return { data: [] };
      unexpected("unexpected RPC " + name);
    },
    from(table) {
      let owner;
      return {
        select() { return this; }, order() { return this; }, limit() { return this; },
        in() { return this; }, gt() { return this; }, gte() { return this; },
        eq(key, value) { if (key === "user_id") owner = value; return this; },
        maybeSingle() { return { data: table === "github_connections" ? { access_token: "token-" + owner } : null }; },
        range() {
          return { data: table === "bookmarks" ? [] : [{ issue_url: issue.html_url,
            action: "view_issue", source: "seo", created_at: "2026-03-01T12:00:00Z" }] };
        },
        upsert() { return {}; },
        then(resolve) { resolve({ data: [] }); },
      };
    },
  };
}
async function offline(url, init) {
  const { hostname, pathname, searchParams } = new URL(url);
  if (hostname === "api.github.com") {
    const token = new Headers(init?.headers).get("authorization") || "";
    if (!token.includes("token-")) unexpected("missing user token");
    if (token.includes("token-limit")) {
      throttledCalls++;
      return Response.json({}, { status: 429, headers: { "retry-after": "60" } });
    }
    if (pathname === "/user") return Response.json({ id: 123, login: "owner" });
    if (pathname === "/graphql") return Response.json({ data: { nodes: [{
      id: pr.node_id, url: pr.html_url, closingIssuesReferences: {
        nodes: [{ url: issue.html_url }], pageInfo: { hasNextPage: false },
      },
    }] } });
    if (pathname === "/search/issues") {
      const q = searchParams.get("q");
      const item = q.includes("author:") ? pr : q.includes("assignee:") ? { ...issue, assignees: [{ id: 123 }] } : issue;
      return Response.json({ items: [item], total_count: 1 });
    }
    if (pathname === "/repos/example/project") return Response.json({ stargazers_count: 200, language: "Python" });
  }
  if (hostname === "api.x.ai") {
    const content = JSON.stringify({ language: "python", matches: [{ issueId: 1, matchScore: 0.9, reason: "Test" }] });
    return Response.json({ choices: [{ message: { content } }] });
  }
  if (hostname === "openrouter.ai") {
    if (pathname.endsWith("/embeddings")) return Response.json({ data: [{ embedding: Array(1536).fill(0.1) }] });
    const delta = JSON.stringify({ choices: [{ delta: { content: answer } }] });
    return new Response("data: " + delta + "\n\ndata: [DONE]\n\n", { headers: { "content-type": "text/event-stream" } });
  }
  unexpected("unexpected endpoint " + hostname + pathname);
}
async function handler(name) {
  const bundle = await build({
    entryPoints: ["supabase/functions/" + name + "/index.ts"],
    platform: "neutral", format: "cjs", bundle: true, write: false, external: ["https://*"],
    plugins: [{ name: "offline", setup(builder) {
      builder.onResolve({ filter: /\/supabaseClient\.ts$/ }, () => ({ path: "mock-db", external: true }));
    } }],
  });
  let handle;
  function imports(path) {
    if (path.endsWith("/http/server.ts")) return { serve: fn => { handle = fn; } };
    if (path === "mock-db") return {
      createUserClient: req => db(req.headers.get("Authorization")?.slice(7)),
      createAdminClient: () => db(),
    };
    unexpected("unexpected import " + path);
  }
  const logs = {
    log() {}, warn() {}, error() {},
    info(line) { if (line?.startsWith('{"event":"edge_request_v1"')) events.push(JSON.parse(line)); },
  };
  const env = { get: key => ["XAI_API_KEY", "OPENROUTER_API_KEY"].includes(key) ? "fixture" : undefined };
  new Function("require", "Deno", "fetch", "console", bundle.outputFiles[0].text)(imports, { env }, offline, logs);
  return handle;
}

globalThis.fetch = () => unexpected("unmocked fetch");
const explore = await handler("github-data");
const match = await handler("smart-match");
const sync = await handler("github-sync");
const chat = await handler("kb-query");
const search = { action: "exploreSearch", language: "python" };
const cases = {
  explore: [explore, search, 200, data => data.items?.[0]?.id === 1],
  trending: [explore, { ...search, trending: true }, 200, data => data.items?.[0]?.id === 1],
  smartSearch: [explore, { action: "parseNaturalQuery", query: "Find beginner Python issues" }, 200, data => data.language === "python"],
  smartMatch: [match, { userProfile: { topLanguages: [] }, candidateIssues: [issue] }, 200, data => data.matches?.[0]?.issueId === 1],
  firstMate: [chat, { message: "How do I rebase a git branch?", stream: true }, 200, data => data.answer === answer],
  sync: [sync, {}, 200, data => data.attributedCount === 1],
  expired: [explore, search, 401, data => data.code === "SIGN_IN_REQUIRED"],
  limited: [explore, { ...search, keywords: "sidebar" }, 429, data => data.code === "GITHUB_RATE_LIMIT"],
};
const mix = ["limited", "expired", "sync", "sync", "firstMate", "firstMate",
  "smartMatch", "smartMatch", "smartSearch", "smartSearch", "smartSearch",
  "trending", "trending", "trending", ...Array(6).fill("explore")];

async function request(i) {
  const name = mix[i % mix.length];
  const [run, body, status, verify] = cases[name];
  const owner = (name === "limited" ? "limit" : "user") + i;
  const headers = name === "expired" ? {} : { Authorization: "Bearer " + owner };
  const start = performance.now();
  const response = await run(new Request("https://fixture.invalid", {
    method: "POST", headers, body: JSON.stringify(body),
  }));
  let preview = "";
  const data = await readFirstMateResponse(response, text => { preview = text; });
  if (response.status !== status || !verify(data) || (name === "firstMate" && !preview)) {
    throw Error(name + " returned " + response.status + " " + JSON.stringify(data).slice(0, 180));
  }
  return Math.round(performance.now() - start);
}

console.log("Offline mixed bursts, one request per simulated user. All providers are fixtures.");
for (const users of process.argv.includes("--smoke") ? [100] : [100, 250, 500, 1000, 2000]) {
  events.length = settled = 0;
  const results = await Promise.allSettled(Array.from({ length: users }, (_, i) => request(i)));
  const failures = results.filter(r => r.status === "rejected");
  for (const item of failures) errors.add(item.reason.message);
  if (errors.size) throw Error([...errors].join("\n").slice(0, 1200));
  const counts = Array.from({ length: users }, (_, i) => mix[i % mix.length]);
  assert.equal(throttledCalls, Math.ceil(users / mix.length), "Repeated searches must respect the per-user cooldown");
  assert.equal(pending.size, 0);
  assert.equal(settled, counts.filter(name => name === "smartMatch" || name === "firstMate").length);
  for (const status of [401, 429]) {
    assert.equal(events.filter(e => e.status === status).length, counts.filter(name => cases[name][2] === status).length);
  }
  const timings = results.map(r => r.value).sort((a, b) => a - b);
  console.log({ users, expectedRejections: counts.filter(name => cases[name][2] !== 200).length,
    settled, p95Ms: timings[Math.ceil(users * 0.95) - 1], maxMs: timings.at(-1) });
}
