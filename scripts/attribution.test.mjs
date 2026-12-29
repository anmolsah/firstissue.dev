import { monitorEdge } from "../supabase/functions/_shared/edgeMetrics.ts";
import * as impact from "../supabase/functions/_shared/impactScore.js";
import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { transform } from "esbuild";
import { linkedIssuesByPR, loadUserDiscoverySignals, resolveFirstIssueAttribution } from "../supabase/functions/_shared/attribution.ts";

const repo = "https://github.com/example/project";
const issue = repo + "/issues/12";
const other = "https://github.com/other/project/issues/12";
const before = "2026-03-01T12:00:00Z";
const opened = "2026-03-03T12:00:00Z";
const click = { via: "click", issue_url: issue, created_at: before, action: "view_issue", source: "seo" };
const pr = {
  node_id: "PR_A", html_url: repo + "/pull/99", number: 99, user: { id: 123 },
  title: "See #12", body: "Also #123", state: "closed", created_at: opened,
  pull_request: { merged_at: "2026-03-05T12:00:00Z" },
};

test("exact issue and strictly earlier discovery are required", () => {
  for (const target of [issue + "3", other, repo, pr.html_url, issue + "foo", issue.replace("github.com", "elsewhere.invalid")]) {
    assert.equal(resolveFirstIssueAttribution([click], [target], opened).discovered_on_firstissue, false);
  }
  for (const timestamp of [opened, "2026-04-01", "bad", null]) {
    assert.equal(resolveFirstIssueAttribution([{ ...click, created_at: timestamp }], [issue], opened).discovered_on_firstissue, false);
  }
  assert.equal(resolveFirstIssueAttribution([click], [issue], undefined).discovered_on_firstissue, false);
  const early = { ...click, issue_url: other.toUpperCase() + "?utm_source=test#comment", source: "smart_match", created_at: "2026-01-01" };
  const result = resolveFirstIssueAttribution([click, early], [issue, other], opened);
  assert.deepEqual(result, { discovered_on_firstissue: true, attributed_issue_url: other,
    attributed_via: "smart_match_click", discovered_at: early.created_at });
  assert.equal(resolveFirstIssueAttribution([{ ...click, via: "bookmark" }], [issue], opened).attributed_via, "bookmark");
});

function signalsClient(events) {
  return {
    from(table) {
      return {
        select() { return this; },
        eq(key, value) { assert.equal(key, "user_id"); assert.equal(value, "owner"); return this; },
        order() { return this; },
        range(start, end) { return { data: table === "bookmarks" ? [] : events.slice(start, end + 1) }; },
      };
    },
  };
}

test("pagination reaches later events, ignoring repo links and PR URLs", async () => {
  const events = [...Array(1000).fill({ ...click, action: "repo_link" }), { ...click, issue_url: pr.html_url }, click];
  const result = await loadUserDiscoverySignals(signalsClient(events), "owner");
  assert.equal(result.length, 1);
  assert.equal(result[0].issue_url, issue);
});

function graph(links, url = pr.html_url) {
  return Response.json({ data: { nodes: [{
    id: pr.node_id, url, closingIssuesReferences: {
      nodes: links.map(url => ({ url })), pageInfo: { hasNextPage: false, endCursor: null },
    },
  }] } });
}

test("only the requested GitHub PR can provide closing links", async t => {
  const fetch = t.mock.method(globalThis, "fetch", async () => graph([other, other, pr.html_url]));
  assert.deepEqual((await linkedIssuesByPR([pr], "fixture")).get(pr.node_id), [other]);
  assert.equal(fetch.mock.calls[0].arguments[0], "https://api.github.com/graphql");
  assert.deepEqual(JSON.parse(fetch.mock.calls[0].arguments[1].body).variables.ids, ["PR_A"]);
  fetch.mock.mockImplementation(async () => graph([issue], repo + "/pull/19"));
  assert.equal((await linkedIssuesByPR([pr], "fixture")).size, 0);
  fetch.mock.mockImplementation(async () => Response.json({ errors: [{ message: "unavailable" }] }));
  assert.equal((await linkedIssuesByPR([pr], "fixture")).size, 0);
  assert.equal((await linkedIssuesByPR([pr])).size, 0);
});

// Capture the Edge handler without starting a server or importing Deno modules.
async function handler(name, mocks, env = {}) {
  const path = new URL("../supabase/functions/" + name + "/index.ts", import.meta.url);
  const { code } = await transform(await readFile(path, "utf8"), { loader: "ts", format: "cjs" });
  const attribution = await import("../supabase/functions/_shared/attribution.ts");
  let handle;
  const searchCache = await import("../supabase/functions/_shared/githubSearchCache.ts");
  const imports = (id) => {
    if (id.endsWith("edgeMetrics.ts")) return { monitorEdge };
    if (id.endsWith("githubSearchCache.ts")) return searchCache;
    if (id.endsWith("server.ts")) return { serve: fn => { handle = fn; } };
    if (id.endsWith("attribution.ts")) return attribution;
    if (id.endsWith("impactScore.js")) return impact;
    return mocks;
  };
  new Function("require", "Deno", code)(imports, { env: { get: key => env[key] } });
  return handle;
}

test("sync uses linked issues, the authenticated author and a single PR credit", async t => {
  const writes = {};
  const user = { id: "owner", identities: [{ provider: "github", id: "123" }] };
  const auth = { getUser: async () => ({ data: { user } }) };
  const sync = await handler("github-sync", {
    createUserClient: () => ({ auth, ...signalsClient([click]) }),
    createAdminClient: () => ({ from: table => ({ upsert: rows => { writes[table] = rows; return {}; } }) }),
    storedGitHubToken: async () => "fixture",
  });
  let linked = [issue + "3"];
  t.mock.method(globalThis, "fetch", async url => {
    if (url.endsWith("/user")) return Response.json({ id: 123, login: "owner" });
    if (url.includes("assignee:")) return Response.json({ items: [12,123].map(number => ({
      html_url: repo + "/issues/" + number, number, assignees: [{ id: 123 }], created_at: "2024-02-01",
    })) });
    if (url.includes("author:")) return Response.json({ items: [pr, { ...pr, user: { id: 987 }, number: 100 }] });
    if (url.endsWith("graphql")) return linked ? graph(linked) : Response.json({ errors: [{ message: "unavailable" }] });
    throw new Error("Unexpected endpoint");
  });
  const run = async () => (await sync(new Request("https://example.test"))).json();
  assert.equal((await run()).attributedCount, 0);
  assert.equal(writes.contributions[0].pr_url, null);
  assert.equal(writes.contributions[0].assigned_at, null);
  linked = [issue + "3", issue];
  assert.equal((await run()).attributedCount, 1);
  assert.equal(writes.contributions[0].attributed_issue_url, issue);
  assert.equal(writes.contributions.filter(row => row.pr_url).length, 1);
  assert.equal(writes.badge_activity.filter(row => row.pr_status === "merged").length, 1);
  const previous = writes.contributions;
  linked = null;
  assert.equal((await run()).success, false);
  assert.equal(writes.contributions, previous, "an incomplete lookup must not overwrite valid evidence");
  linked = [];
  assert.equal((await run()).attributedCount, 0);
  assert.notEqual(writes.contributions, previous);

});

test("the exact issue proxy uses only the authenticated account and preserves rate limits", async t => {
  const proxy = await handler("github-data", {
    getCorsHeaders: () => ({}),
    createUserClient: () => ({ auth: { getUser: async () => ({ data: { user: { id: "owner" } } }) } }),
    createAdminClient: () => ({}),
    storedGitHubToken: async (_, owner) => { assert.equal(owner, "owner"); return "stored-fixture"; },
  });
  const fetch = t.mock.method(globalThis, "fetch", async (url, opts) => {
    assert.equal(url, "https://api.github.com/repos/example/project/issues/12");
    assert.equal(opts.headers.Authorization, "Bearer stored-fixture");
    return Response.json({ message: "Rate limit exceeded" }, { status: 403, headers: { "retry-after": "30" } });
  });
  const run = repo => proxy(new Request("https://example.test", { method: "POST",
    body: JSON.stringify({ action: "exactIssue", number: 12, repo, userId: "other", token: "untrusted" }) }));
  assert.equal((await run("example/..")).status, 400);
  assert.equal(fetch.mock.callCount(), 0);
  const payload = await (await run("example/project")).json();
  assert.equal(payload.status, 403);
  assert.equal(payload.headers["retry-after"], "30");
  assert.doesNotMatch(JSON.stringify(payload), /stored-fixture/);
});

function searchFixture() {
  return {
    getCorsHeaders: () => ({}),
    createUserClient: req => ({ auth: { getUser: async () => {
      const id = req.headers.get("Authorization").slice(7);
      return { data: { user: id === "invalid" ? null : { id } } };
    } } }),
    createAdminClient: () => ({}),
    storedGitHubToken: async (_, id) => id === "missing" ? null : "stored-" + id,
  };
}

test("Live searches require a session and its stored connection even with a server key or spoofed body", async t => {
  const proxy = await handler("github-data", searchFixture(), { GITHUB_API_TOKEN: "server" });
  const upstream = t.mock.method(globalThis, "fetch", async () => new Response("", { status: 401 }));
  for (const action of ["exploreSearch", "fetchIssues", "extractProfile"]) {
    for (const [id, status] of [["", 401], ["invalid", 401], ["missing", 409], ["revoked", 409]]) {
      const res = await proxy(new Request("https://example.test", { method: "POST",
        headers: id ? { Authorization: "Bearer " + id } : {},
        body: JSON.stringify({ action, username: "tester", languages: ["Go"], token: "spoof", userId: "other" }),
      }));
      assert.equal(res.status, status);
      assert.equal((await res.json()).code, status === 409 ? "GITHUB_RECONNECT" : "SIGN_IN_REQUIRED");
    }
  }
  assert.deepEqual(upstream.mock.calls.map(c => c.arguments[1].headers.Authorization), Array(3).fill("Bearer stored-revoked"));
});

test("Trending, GSoC, repository filters and Smart Match profile and candidates use the verified account", async t => {
  const proxy = await handler("github-data", searchFixture(), { GITHUB_API_TOKEN: "server" });
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    calls.push([new URL(url), options.headers.Authorization]);
    return Response.json(url.includes("/users/") ? [] : { items: [], total_count: 0 });
  });
  for (const input of [{ trending: true }, { keywords: "org:example" }, { minStars: 50 },
    { action: "extractProfile", username: "tester" }, { action: "fetchIssues", languages: ["Rust"] }]) {
    const res = await proxy(new Request("https://example.test", { method: "POST", headers: { Authorization: "Bearer two" },
      body: JSON.stringify({ action: "exploreSearch", token: "forged", userId: "one", ...input }),
    }));
    assert.equal(res.status, 200);
    assert.doesNotMatch(await res.text(), /stored-two|forged/);
  }
  assert.ok(calls.every(([, auth]) => auth === "Bearer stored-two"));
  assert.ok(calls.some(([url]) => url.searchParams.get("sort") === "interactions" && url.searchParams.get("q").includes("created:>=")));
  for (const pattern of ["org:example", "/search/repositories", "/users/tester/repos", "/graphql", "language:rust"]) {
    assert.ok(calls.some(([url]) => url.pathname.includes(pattern) || url.searchParams.get("q")?.includes(pattern)), pattern);
  }
});

test("Explore reaches the last ten search results and rejects incomplete GitHub pages", async t => {
  const proxy = await handler("github-data", searchFixture());
  let partial = false;
  const requests = [];
  t.mock.method(globalThis, "fetch", async url => {
    requests.push(new URL(url));
    return Response.json({ items: [], incomplete_results: partial, total_count: 1000 });
  });
  const run = () => proxy(new Request("https://example.test", { method: "POST", headers: { Authorization: "Bearer one" },
    body: JSON.stringify({ action: "exploreSearch", language: "python", page: 34 }) }));
  const page = await run();
  assert.equal(page.status, 200);
  assert.equal(requests[0].searchParams.get("page"), "34");
  assert.ok(requests[0].searchParams.get("q").includes("language:python"));
  partial = true;
  assert.ok((await run()).status >= 400);
});

test("Explore handles a secondary limit once and stops Smart Match retries for the same account", async t => {
  const proxy = await handler("github-data", searchFixture());
  const request = body => proxy(new Request("https://example.test", { method: "POST", headers: { Authorization: "Bearer one" }, body: JSON.stringify(body) }));
  const fetch = t.mock.method(globalThis, "fetch", async () =>
    Response.json({ message: "secondary rate limit" }, { status: 403, headers: { "retry-after": "80" } }));
  for (const input of [
    { action: "exploreSearch", minStars: 20 },
    { action: "exploreSearch", language: "python" },
    { action: "fetchIssues", languages: ["python"] },
  ]) {
    const res = await request(input);
    assert.equal(res.status, 429);
    assert.ok(Number(res.headers.get("Retry-After")) > 0);
    assert.equal((await res.json()).code, "GITHUB_RATE_LIMIT");
  }
  assert.equal(fetch.mock.callCount(), 1);
});

test("Explore coalesces common searches without mixing user tokens, labels, or page numbers", async t => {
  const proxy = await handler("github-data", searchFixture());
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url, opts) => {
    calls.push([new URL(url).searchParams.get("page"), opts.headers.Authorization]);
    await new Promise(resolve => setTimeout(resolve, 20));
    return Response.json({ items: [], total_count: 41 });
  });
  const request = ({ session = "one", ...options }) => proxy(new Request("https://example.test", {
    method: "POST", headers: { Authorization: "Bearer " + session }, body: JSON.stringify({ action: "exploreSearch", language: "go", ...options }),
  }));
  const pages = await Promise.all([{}, {}, { page: 2 }, { labels: ["bug"] }, { session: "two", token: "forged", userId: "one" }].map(request));
  assert.ok(pages.every(res => res.status === 200));
  assert.equal(calls.length, 4);
  assert.equal(calls.filter(([page]) => page === "2").length, 1);
  assert.deepEqual(calls.map(([, auth]) => auth).filter(Boolean).sort(), ["Bearer stored-one", "Bearer stored-one", "Bearer stored-one", "Bearer stored-two"]);
});

test("Smart Match separates failed searches from empty results and keeps cached widening", async t => {
  const proxy = await handler("github-data", searchFixture(),
    { UPSTASH_REDIS_REST_URL: "https://cache.invalid", UPSTASH_REDIS_REST_TOKEN: "mock" });
  let partial = true;
  let cached = null;
  t.mock.method(globalThis, "fetch", async url => {
    if (url === "https://cache.invalid") return Response.json({ result: JSON.stringify(cached) });
    return Response.json({ items: [], incomplete_results: partial });
  });
  const run = () => proxy(new Request("https://example.test", { method: "POST", headers: { Authorization: "Bearer one" },
    body: JSON.stringify({ action: "fetchIssues", languages: ["Python"] }) }));
  assert.ok((await run()).status >= 400);
  partial = false;
  assert.deepEqual(await (await run()).json(), { issues: [], widened: true });
  cached = { issues: [{ id: 12 }], widened: true };
  assert.deepEqual(await (await run()).json(), cached);
});

test("embedded scores respect a free account's cutoff, paid refresh and failed proof reads", async () => {
  const cutoff = "2026-10-11T10:00:00Z";
  const frozen = { username: "tester", prCount: 2, totalImpact: 180 };
  const profile = { id: "owner", github_username: "tester", badge_stats: frozen, badge_stats_frozen_at: cutoff };
  const prior = [{ impact_score: 150 }, { impact_score: 30 }];
  let paid = false;
  let outage = false;
  const writes = [];
  const db = {
    from(table) {
      if (table === "profiles") return {
        select() { return this; }, eq() { return this; }, maybeSingle: () => ({ data: profile }),
        update(row) { writes.push(row.badge_stats); return this; },
      };
      assert.equal(table, "user_attestations");
      return {
        select() { return this; },
        eq() {
          if (outage) return { error: { message: "unavailable" } };
          return {
            data: [...prior, { impact_score: 40 }],
            lte(col, date) {
              assert.equal(col, "created_at");
              assert.equal(date, cutoff);
              return { data: prior };
            },
          };
        },
      };
    },
  };
  const svg = await handler("badge-svg", {
    createAdminClient: () => db, isActiveSupporter: () => paid,
  });
  const render = async () => (await svg(new Request("https://example.test/?u=tester&style=flat"))).text();
  assert.match(await render(), /2 PRs .* 130 impact/);
  assert.equal(writes.length, 0);
  paid = true;
  assert.match(await render(), /3 PRs .* 170 impact/);
  assert.equal(writes[0].scoreVersion, 1);
  outage = true;
  assert.match(await render(), /temporarily unavailable/);
  assert.equal(writes.length, 1);
});

test("public statistics reject missing years, GraphQL errors and incomplete fields", async t => {
  const stats = await handler("github-data", { getCorsHeaders: () => ({}) }, { GITHUB_API_TOKEN: "server" });
  const collection = n => ({ totalCommitContributions: n, totalPullRequestContributions: 1,
    contributionCalendar: { totalContributions: n + 1 } });
  let years = { y2024: collection(2), y2025: collection(5) };
  let errors;
  let fail = false;
  t.mock.method(globalThis, "fetch", async (_, opts) => {
    assert.equal(opts.headers.Authorization, "Bearer server");
    if (JSON.parse(opts.body).query.includes("contributionYears")) {
      return Response.json({ data: { user: { contributionsCollection: {
        ...collection(3), contributionYears: [2024, 2025],
      } } } });
    }
    if (fail) throw new Error("unavailable");
    return Response.json({ data: { user: years }, errors });
  });
  const run = async () => (await (await stats(new Request("https://example.test", {
    method: "POST", body: JSON.stringify({ action: "contributionStats", username: "tester", token: "client" }),
  }))).json()).stats;
  const complete = await run();
  assert.equal(complete.totalCommits, 7);
  assert.equal(complete.period, "all_time");
  errors = [{ message: "incomplete" }];
  assert.equal((await run()).period, "last_year");
  errors = undefined;
  years = { y2024: collection(2) };
  assert.equal((await run()).totalCommits, 3);
  years.y2025 = {};
  assert.equal((await run()).period, "last_year");
  fail = true;
  assert.equal((await run()).period, "last_year");
});

test("Proof of Work checks the author, actual linked issue and PR opening date", async t => {
  const user = { id: "owner", identities: [{ provider: "github", id: "123" }] };
  const writes = [];
  const signals = signalsClient([click]);
  const verify = await handler("verify-contribution", {
    getCorsHeaders: () => ({}),
    createUserClient: () => ({ auth: { getUser: async () => ({ data: { user } }) } }),
    createAdminClient: () => ({
      from: name => name === "user_attestations"
        ? { select() { return this; }, eq() { return this; }, maybeSingle() { return { data: null }; }, insert: row => { writes.push(row); return {}; } } : signals.from(name),
    }),
    storedGitHubToken: async () => "fixture",
    isActiveSupporter: async () => true,
  });
  let linksAvailable = true;
  const data = { ...pr, additions: 900, merged: true, merged_at: pr.pull_request.merged_at,
    base: { repo: { full_name: "example/project" } } };
  t.mock.method(globalThis, "fetch", async url => {
    if (url.endsWith("/pulls/99")) return Response.json(data);
    if (url.endsWith("/repos/example/project")) return Response.json({ stargazers_count: 10001 });
    if (url.endsWith("/graphql")) return linksAvailable ? graph([issue]) : Response.json({ errors: [{}] });
    return Response.json({});
  });
  const run = () => verify(new Request("https://example.test", { method: "POST",
    body: JSON.stringify({ prUrl: pr.html_url, userId: "forged", githubUsername: "forged" }) }));
  assert.equal((await run()).status, 200);
  assert.equal(writes[0].user_id, "owner");
  assert.equal(writes[0].impact_score, 100);
  assert.equal(writes[0].attributed_issue_url, issue);
  assert.equal(writes[0].pr_created_at, opened);
  data.created_at = "2026-02-01";
  assert.equal((await run()).status, 200);
  assert.equal(writes[1].discovered_on_firstissue, false);
  data.merged_at = null;
  assert.equal((await run()).status, 400);
  data.merged_at = pr.pull_request.merged_at;
  data.created_at = undefined;
  assert.equal((await run()).status, 503);
  data.created_at = opened;
  linksAvailable = false;
  assert.equal((await run()).status, 503);
  data.user = { id: 999 };
  assert.equal((await run()).status, 403);
  assert.equal(writes.length, 2);
});

test("closing issues on later pages count only after all pages succeeded", async t => {
  const call = t.mock.method(globalThis, "fetch", async (_, options) => {
    const { after } = JSON.parse(options.body).variables;
    if (after === "page2") return graph([issue]);
    return Response.json({data:{nodes:[{
      id:pr.node_id, url:pr.html_url, closingIssuesReferences:{
        nodes:[{url:other}], pageInfo:{hasNextPage:true,endCursor:"page2"},
      },
    }]}});
  });
  assert.deepEqual((await linkedIssuesByPR([pr], "fixture")).get(pr.node_id), [other, issue]);
  assert.equal(call.mock.callCount(), 2);
});

test("a missing final page or malformed reference cannot erase previous discovery", async t => {
  let page;
  t.mock.method(globalThis, "fetch", async () => Response.json({ data: { nodes: [
    { id: pr.node_id, url: pr.html_url, closingIssuesReferences: page },
  ] } }));
  for (page of [
    { nodes: [] },
    { nodes: [{ url: issue }], pageInfo: { hasNextPage: true, endCursor: null } },
    { nodes: [{ url: "invalid" }], pageInfo: { hasNextPage: false } },
    { nodes: [], pageInfo: { hasNextPage: true, endCursor: "repeated" } },
  ]) {
    assert.equal((await linkedIssuesByPR([pr], "fixture")).size, 0);
  }
  await assert.rejects(loadUserDiscoverySignals(signalsClient({ slice: () => null }), "owner"), /Incomplete discovery/);
});

test("proof summary refresh checks ownership and preserves metrics on partial GitHub data", async t => {
  const existing = { id: "card", user_id: "owner", repo_name: "example/project", pr_number: 99,
    verified_github_id: "123", repo_stars: 22, additions: 8, changed_files: 2 };
  const user = { id: "owner", identities: [{ provider: "github", id: "123" }] };
  let updated;
  let summary;
  let modelCalls = 0;
  const filters = [];
  const db = {
    from() { return this; }, select() { return this; },
    eq(k, v) { filters.push([k, v]); return this; },
    single() { return { data: existing }; },
    update(row) { updated = row; return this; },
  };
  const verify = await handler("verify-contribution", {
    createAdminClient: () => db, getCorsHeaders: () => ({}),
    createUserClient: () => ({ auth: { getUser: async () => ({ data: { user } }) } }),
  }, { OPENROUTER_API_KEY: "fixture", GITHUB_API_TOKEN: "fixture" });
  const github = { ...pr, user: { id: 987 }, merged: true, merged_at: pr.pull_request.merged_at,
    base: { repo: { full_name: "example/project" } } };
  t.mock.method(globalThis, "fetch", async url => {
    if (url.endsWith("/pulls/99")) return Response.json(github);
    if (url.endsWith("/chat/completions")) {
      modelCalls++;
      return Response.json({ choices: [{ message: { content: JSON.stringify(summary) } }] });
    }
    return new Response(null, { status: 503 });
  });
  const run = () => verify(new Request("https://example.test", { method: "POST",
    body: JSON.stringify({ action: "summarize-existing", attestationId: "card" }) }));
  assert.equal((await run()).status, 403);
  assert.equal(modelCalls, 0);
  github.user = pr.user;
  summary = { headline: {} };
  assert.equal((await run()).status, 500);
  assert.equal(updated, undefined);
  summary = { headline: "Fix", impact_summary: "Fixed issue", tech_stack: "invalid",
    technical_highlights: [null, "Valid", {}] };
  assert.equal((await run()).status, 200);
  assert.deepEqual(filters.slice(-2), [["id", "card"], ["user_id", "owner"]]);
  assert.equal(updated.repo_stars, 22);
  assert.equal(updated.additions, 8);
  assert.deepEqual(updated.tech_stack, []);
  assert.deepEqual(updated.technical_highlights, ["Valid"]);
});
