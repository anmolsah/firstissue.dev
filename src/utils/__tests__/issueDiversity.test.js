import test from "node:test";
import assert from "node:assert/strict";
import { diversifyByRepo, mergeCommunityFirst } from "../issueDiversity.js";

test("diversifyByRepo distributes ALL issues round-robin across repos without cutting any issue", () => {
  const input = [];
  for (let i = 1; i <= 6; i++) {
    input.push({ id: `omna-${i}`, repo_full_name: "gaurjin/omna-plugin" });
  }
  for (let i = 1; i <= 3; i++) {
    input.push({ id: `brig-${i}`, repo_full_name: "escoffier-labs/brigadestack" });
  }
  for (let i = 1; i <= 2; i++) {
    input.push({ id: `glitch-${i}`, repo_full_name: "fulminegit/glitchmuseum" });
  }

  const out = diversifyByRepo(input);

  // Zero issues dropped: 6 + 3 + 2 = 11 total
  assert.equal(out.length, 11);
  // Round 1: 1 from each of the 3 repos
  assert.deepEqual(
    out.slice(0, 3).map((x) => x.id),
    ["omna-1", "brig-1", "glitch-1"]
  );
  // Round 2: 2nd from each of the 3 repos
  assert.deepEqual(
    out.slice(3, 6).map((x) => x.id),
    ["omna-2", "brig-2", "glitch-2"]
  );
  // Round 3: remaining repos continue fairly
  assert.deepEqual(
    out.slice(6, 8).map((x) => x.id),
    ["omna-3", "brig-3"]
  );
  // Remaining omna issues preserved at the end
  assert.deepEqual(
    out.slice(8).map((x) => x.id),
    ["omna-4", "omna-5", "omna-6"]
  );
});

test("mergeCommunityFirst shows all community issues first, then unique live issues", () => {
  const community = [
    { id: "c1", html_url: "https://github.com/a/1/issues/1", _from_community_index: true },
    { id: "c2", html_url: "https://github.com/b/2/issues/1", _from_community_index: true },
    { id: "c3", html_url: "https://github.com/c/3/issues/1", _from_community_index: true },
  ];
  const live = [
    { id: 1001, html_url: "https://github.com/a/1/issues/1" }, // duplicate of c1
    { id: 1002, html_url: "https://github.com/x/1/issues/1" },
    { id: 1003, html_url: "https://github.com/y/1/issues/1" },
  ];

  const merged = mergeCommunityFirst(community, live);

  assert.equal(merged.length, 5);
  assert.deepEqual(
    merged.map((m) => m.id),
    ["c1", "c2", "c3", 1002, 1003]
  );
  assert.equal(merged[0]._from_community_index, true);
});
