import assert from "node:assert/strict";
import { test } from "node:test";
import { syncIndexedIssues } from "./sync-indexed-issues.mjs";

const projects = Array.from({ length: 16 }, (_, i) => ({ repo: `owner/repo${i}` }));
const options = {
  projects, baseUrl: "https://example.invalid", key: "test-key",
  wait: () => assert.fail("Unexpected retry"),
};
const result = (reposSynced = 5) => Response.json({
  success: reposSynced > 0, reposAttempted: 5, reposSynced, issuesIndexed: reposSynced * 2,
  errors: reposSynced < 5 ? ["owner/example: GitHub search failed (422)"] : [],
}, { status: reposSynced ? 200 : 503 });

test("recovers from a Cloudflare 520 without replaying previous batches", async t => {
  const calls = [], waits = [], warnings = [];
  t.mock.method(console, "warn", message => warnings.push(message));
  const totals = await syncIndexedIssues({
    ...options,
    wait: ms => waits.push(ms),
    request: async (url, init) => {
      assert.equal(url.href, "https://example.invalid/functions/v1/sync-indexed-issues");
      assert.equal(init.headers.Authorization, "Bearer test-key");
      assert.equal(init.method, "POST");
      assert.ok(init.signal);
      calls.push(JSON.parse(init.body));
      if (calls.length === 2) {
        return new Response("<html>private gateway detail</html>", {
          status: 520, headers: { "cf-ray": "sample-ray" },
        });
      }
      return result();
    },
  });
  assert.deepEqual(waits, [15_000]);
  assert.match(warnings[0], /Batch 2.*520.*sample-ray/);
  assert.doesNotMatch(warnings[0], /private gateway detail|test-key/);
  assert.equal(calls.length, 6);
  assert.deepEqual(calls[1], calls[2]);
  calls.splice(1, 1);
  assert.ok(calls.every(c => c.limit === 5 && c.maxIssuesPerRepo === 20 && c.prCommunityRepos.length <= 4));
  assert.deepEqual(calls.flatMap(c => c.prCommunityRepos).sort(byRepo), [...projects].sort(byRepo));
  assert.deepEqual(totals, { reposAttempted: 25, reposSynced: 25, issuesIndexed: 50 });
  function byRepo(a, b) { return a.repo.localeCompare(b.repo); }
});

test("network failures and rate limits have bounded retries, even after earlier success", async () => {
  let calls = 0;
  const waits = [];
  await assert.rejects(syncIndexedIssues({
    ...options, wait: ms => waits.push(ms),
    request: async () => {
      calls++;
      if (calls === 1) return result();
      if (calls === 2) throw new TypeError("connection lost");
      if (calls === 3) return new Response(null, { status: 429, headers: { "retry-after": "40" } });
      return new Response(null, { status: 504 });
    },
  }), /Batch 2.*attempt 3.*504/);
  assert.deepEqual(waits, [15_000, 40_000]);
  assert.equal(calls, 4);
});

test("authorization failures, application errors and invalid success results fail immediately", async () => {
  for (const status of [401, 403, 500, 200]) {
    await assert.rejects(syncIndexedIssues({
      ...options, request: async () => Response.json({ error: "unexpected" }, { status }),
    }), new RegExp(`HTTP ${status}`));
  }
});

test("repository failures advance the queue and a completely unsuccessful sync fails", async () => {
  let calls = 0;
  const partial = await syncIndexedIssues({ ...options, request: async () => result(++calls === 1 ? 0 : 4) });
  assert.equal(calls, 5);
  assert.equal(partial.reposSynced, 16);
  await assert.rejects(syncIndexedIssues({ ...options, request: async () => result(0) }), /No repositories synced/);
});
