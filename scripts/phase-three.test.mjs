import test from "node:test";
import assert from "node:assert/strict";
import { loadPublicStats } from "../src/services/publicProfileStats.js";
import { renderProfilePage } from "./generate-profile-pages.mjs";
import { impactPoints, scoreMergedPR, totalImpactPoints } from "../supabase/functions/_shared/impactScore.js";

test("impact v1 preserves weights and caps each new or previously issued proof", () => {
  const pr = { additions: 10, deletions: 20, comments: 2, review_comments: 1 };
  assert.deepEqual([100, 101, 1000, 1001, 10000, 10001].map(stars => scoreMergedPR(pr, stars)),
    [27, 37, 37, 57, 57, 77]);
  assert.equal(scoreMergedPR({ additions: 900 }, 10001), 100);
  const legacy = Object.freeze({ impact_score: 150 });
  assert.equal(totalImpactPoints([legacy, { impact_score: 41 }]), 141);
  assert.equal(legacy.impact_score, 150);
  const page = renderProfilePage({ github_username: "tester" },
    [{ ...legacy, repo_name: "test/repo", pr_number: 12 }, { impact_score: 41, repo_name: "test/repo", pr_number: 18 }]);
  assert.match(page, /141 impact points/);
  assert.match(page, /\+100 impact/);
  assert.doesNotMatch(page, /\+150 impact/);
  for (const invalid of [null, -1, undefined, "invalid", Infinity]) assert.equal(impactPoints(invalid), 0);
});

const lookup = (stats, signal = new AbortController().signal) =>
  loadPublicStats("test-user", async () => ({ data: { stats } }), signal);

test("public profiles keep actual zero activity separate from unavailable totals", async t => {
  const calls = t.mock.method(globalThis, "fetch", async () => new Response(null, { status: 403 }));
  const complete = await lookup({ period: "all_time", totalContributions: 0, totalCommits: 0 });
  assert.equal(complete.totalCommits, 0);
  assert.match(complete.source, /All time/);
  const recent = await lookup({ period: "last_year", totalContributions: 50, totalCommits: 30 });
  assert.match(recent.source, /12 months/);
  assert.equal(calls.mock.callCount(), 0);
  const unavailable = await lookup({ totalContributions: 76, totalCommits: 12 });
  assert.equal(unavailable.period, "unavailable");
  assert.equal(unavailable.totalCommits, undefined);
  calls.mock.mockImplementation(async () => Response.json([]));
  assert.equal((await lookup(null)).period, "unavailable");
});

test("event fallback labels samples, handles missing commit counts and avoids double counts", async t => {
  const event = { id: "a", type: "PushEvent", payload: { size: 6, commits: [1, 2] } };
  const fetch = t.mock.method(globalThis, "fetch", async () => Response.json([event, event]));
  const sample = await lookup(null);
  assert.equal(sample.period, "sample");
  assert.equal(sample.totalContributions, 1);
  assert.equal(sample.totalCommits, 6);
  fetch.mock.mockImplementation(async url => url.endsWith("page=1")
    ? Response.json(Array.from({ length: 100 }, (_, id) => ({ id: String(id), type: "PushEvent" })))
    : new Response(null, { status: 503 }));
  const partial = await lookup(null);
  assert.match(partial.source, /partial sample/);
  assert.equal(partial.totalContributions, 100);
  assert.equal(partial.totalCommits, null);
  const controller = new AbortController();
  controller.abort();
  assert.equal(await lookup(null, controller.signal), null);
  assert.equal(fetch.mock.callCount(), 3);
});
