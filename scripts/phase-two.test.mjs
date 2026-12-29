import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { transformSync } from "esbuild";
import {
  EXPLORE_PRESETS, matchesIndexedKeywords, parseNaturalLanguageQuery,
} from "../src/utils/naturalLanguageSearch.js";
import { checkSearchResponse } from "../src/utils/searchBackoff.js";
import * as preferences from "../src/utils/smartMatchPreferences.js";

test("intent retains Go tasks and avoids accidental API matches in FastAPI", () => {
  const docs = parseNaturalLanguageQuery("find me Go docs");
  assert.equal(docs.filters.language, "go");
  assert.equal(docs.filters.keywords, "documentation");
  assert.equal(parseNaturalLanguageQuery("fix bugs in C++").filters.language, "c++");
  assert.equal(parseNaturalLanguageQuery("tests in Scala").filters.language, "scala");
  assert.equal(parseNaturalLanguageQuery("show me FastAPI bugs").filters.keywords, "FastAPI");
});

test("community issue presets allow alternatives and require all ordinary terms", () => {
  const issue = { title: "Improve README layout", body: "React", number: 45 };
  for (const id of ["docs", "ui"]) {
    const preset = EXPLORE_PRESETS.find(p => p.id === id);
    assert.equal(matchesIndexedKeywords(issue, preset.keywords), true);
  }
  assert.equal(matchesIndexedKeywords(issue, "repo:owner/name react #45"), true);
  assert.equal(matchesIndexedKeywords(issue, "react missing"), false);
  assert.equal(matchesIndexedKeywords(issue, "api OR styles"), false);
});

// Exercise the actual service code without creating a Supabase client or touching browser storage.
function services(response = {}, requests = [], indexed = []) {
  const storage = new Map();
  const local = {
    getItem: key => storage.get(key),
    setItem: (key, value) => storage.set(key, value),
  };
  const supabase = {
    functions: { invoke: async (fn, { body }) => { requests.push([fn, body]); return typeof response === "function" ? response(fn) : response; } },
    or() { return this; }, order() { return this; }, in: async () => ({ data: [] }), limit: async () => ({ data: indexed }),
    from() { return this; }, select() { return this; }, update() { return this; },
    eq() { return this; }, single: async () => ({ error: { message: "offline" } }),
    upsert: async () => ({}),
  };
  function load(name) {
    const source = readFileSync(new URL("../src/services/" + name + ".js", import.meta.url), "utf8");
    const { code } = transformSync(source, { format: "cjs", define: { "import.meta.env.DEV": "false" } });
    const mod = {};
    const imports = { supabase, waitForGitHubConnection: async () => {}, checkSearchResponse,
      fetchUserAffinitySignals: async () => null, rankCandidatesForUser: items => items, ...preferences, getIssueRepoSlug: () => "owner/name",
      classifyIssueTaskType: () => "docs", getIssueLabelNames: () => [] };
    new Function("module", "require", "localStorage", code)(mod, () => imports, local);
    return mod.exports;
  }
  return { smart: load("smartMatch"), signals: load("userSignals") };
}

test("Smart Match sends search criteria only, leaving credentials and account selection to the server", async () => {
  const requests = [];
  const { smart } = services({ data: { profile: {}, issues: [] } }, requests);
  await smart.extractUserProfile("tester");
  await smart.fetchCandidateIssues(["Go"], ["bug"], true);
  assert.deepEqual(requests, [
    ["github-data", { action: "extractProfile", username: "tester" }],
    ["github-data", { action: "fetchIssues", languages: ["Go"], preferredLabels: ["bug"], forceRefresh: true }],
  ]);
});

test("Smart Match can rank indexed issues with confirmed preferences when GitHub needs reconnecting", async () => {
  const requests = [];
  const { smart } = services(fn => fn === "smart-match"
    ? { data: { matches: [{ issueId: 45, matchScore: 90 }] } }
    : { error: { context: new Response(null, { status: 409 }) } }, requests, [
    { id: 45, repo_full_name: "demo/public", title: "Update docs", language: "Go", issue_url: "https://github.com/demo/public/issues/1" },
  ]);
  const result = await smart.runSmartMatch("tester", "", { preferences: { stack: ["Go"] } });
  assert.equal(result.issues[0].id, 45);
  assert.equal(result.issues[0].matchScore, 90);
  assert.deepEqual(requests.map(([name, body]) => body.action || name), ["extractProfile", "fetchIssues", "smart-match"]);
});

test("local preferences and dismissed issues stay with their owner when profiles go offline", async () => {
  const { smart, signals } = services();
  await smart.saveSmartMatchPreferences("one", { stack: ["React"] });
  assert.deepEqual((await smart.fetchSmartMatchPreferences("one")).stack, ["React"]);
  assert.equal(await smart.fetchSmartMatchPreferences("two"), null);
  assert.equal(await smart.fetchSmartMatchPreferences(null), null);
  const issue = { html_url: "https://github.com/owner/name/issues/32" };
  await signals.recordDismissal({ userId: "one", issue });
  assert.ok(signals.getLocalDismissedUrls("one").has(issue.html_url));
  assert.equal(signals.getLocalDismissedUrls("two").size, 0);
  await signals.undoDismissal({ userId: "one", issueUrl: issue.html_url });
  assert.equal(signals.getLocalDismissedUrls("one").size, 0);
});

test("only explicit quota errors exhaust Smart Match, including split HTTP bodies", async () => {
  const part = new TextEncoder();
  const body = new ReadableStream({ start(controller) {
    controller.enqueue(part.encode('{"code":"SMART_MATCH_'));
    controller.enqueue(part.encode('QUOTA_EXCEEDED","quota":{"remaining":0}}'));
    controller.close();
  } });
  const match = context => services({ error: { context } }).smart.getAIMatchedIssues({}, []);
  const denied = await match(new Response(body, { status: 429 }));
  assert.equal(denied.quotaExceeded, true);
  assert.equal(denied.quota.remaining, 0);
  for (const status of [401, 403, 429]) {
    const transient = await match(new Response("temporarily unavailable", { status }));
    assert.equal(transient.blocked, true);
    assert.ok(!transient.quotaExceeded);
  }
});
