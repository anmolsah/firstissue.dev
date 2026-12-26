import test from "node:test";
import assert from "node:assert/strict";
import { leafPositions, prepareContributors, sizes } from "../src/components/tree/contributors.js";

test("every contributor can be found across groups, including the oldest leaf", () => {
  const raw = Array.from({ length: 1001 }, (_, i) => ({
    id: String(i + 1), name: "Person " + (i + 1), github: "user" + (i + 1),
    message: "PR #" + (2000 + i), branch: i % 2 ? "left" : "right",
  }));
  const people = prepareContributors(raw);
  assert.equal(people[0].id, "1001");
  assert.equal(people.at(-1).cohort, "genesis");
  for (const term of ["@user900", "person 900", "#900", "pr #2899"]) {
    const found = people.filter(person => person.keywords.includes(term));
    assert.deepEqual(found.map(p => p.id), ["900"]);
  }
  for (const size of Object.values(sizes)) {
    const pages = Array.from({ length: Math.ceil(people.length / size) },
      (_, i) => people.slice(i * size, (i + 1) * size));
    assert.deepEqual(pages.flat(), people);
    assert.equal(pages.at(-1).at(-1).leaf, "#001");
  }
});

test("partial groups fit inside the tree with no overlapping leaf buttons", () => {
  for (const compact of [true, false]) {
    const limit = compact ? sizes.compact : sizes.wide;
    const diameter = compact ? 12.5 : 6.2;
    const ratio = compact ? 1.07 : 420 / 255;
    for (const grid of [true, false]) {
      for (let count = 0; count <= limit; count++) {
        const positions = leafPositions(count, compact, grid);
        assert.equal(positions.length, count);
        const centers = positions.map(p => [parseFloat(p.left), parseFloat(p.top) / ratio]);
        centers.forEach(([x, y], i) => {
          assert.ok(Math.min(x, 100 - x, y, 100 / ratio - y) >= diameter / 2);
          for (const [a, b] of centers.slice(i + 1)) {
            assert.ok(Math.hypot(a - x, b - y) >= diameter, "overlap at group size " + count);
          }
        });
      }
    }
  }
});
