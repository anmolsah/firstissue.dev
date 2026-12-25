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
    id: pr.node_id, url, closingIssuesReferences: { nodes: links.map(url => ({ url })) },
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
async function handler(name, mocks) {
  const path = new URL("../supabase/functions/" + name + "/index.ts", import.meta.url);
  const { code } = await transform(await readFile(path, "utf8"), { loader: "ts", format: "cjs" });
  const attribution = await import("../supabase/functions/_shared/attribution.ts");
  let handle;
  const imports = (id) => {
    if (id.endsWith("server.ts")) return { serve: fn => { handle = fn; } };
    if (id.endsWith("attribution.ts")) return attribution;
    return mocks;
  };
  new Function("require", "Deno", code)(imports, { env: { get: () => undefined } });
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
  const data = { ...pr, merged: true, merged_at: pr.pull_request.merged_at,
    base: { repo: { full_name: "example/project" } } };
  t.mock.method(globalThis, "fetch", async url => {
    if (url.endsWith("/pulls/99")) return Response.json(data);
    if (url.endsWith("/graphql")) return linksAvailable ? graph([issue]) : Response.json({ errors: [{}] });
    return Response.json({});
  });
  const run = () => verify(new Request("https://example.test", { method: "POST",
    body: JSON.stringify({ prUrl: pr.html_url, userId: "forged", githubUsername: "forged" }) }));
  assert.equal((await run()).status, 200);
  assert.equal(writes[0].user_id, "owner");
  assert.equal(writes[0].attributed_issue_url, issue);
  assert.equal(writes[0].pr_created_at, opened);
  data.created_at = "2026-02-01";
  assert.equal((await run()).status, 200);
  assert.equal(writes[1].discovered_on_firstissue, false);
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
