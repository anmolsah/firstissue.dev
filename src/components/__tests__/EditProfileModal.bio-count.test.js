import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const source = readFileSync(
  join(here, "..", "EditProfileModal.jsx"),
  "utf8",
);

function elementOpenTag(id) {
  const match = source.match(new RegExp(`<(\\w+)[^>]*\\bid="${id}"[^>]*>`, "s"));
  return match ? match[0] : null;
}

test("bio textarea references the character counter via aria-describedby", () => {
  const textarea = source.match(/<textarea\b[^>]*\bid="edit-profile-bio"[^>]*>/s);
  assert.ok(textarea, "bio textarea not found");
  const describedBy = textarea[0].match(/aria-describedby="([^"]+)"/);
  assert.ok(
    describedBy,
    "bio textarea must have aria-describedby pointing at the character counter",
  );
  const counterId = describedBy[1];
  const counterTag = elementOpenTag(counterId);
  assert.ok(
    counterTag,
    `aria-describedby target "${counterId}" must exist as an element id`,
  );
  assert.match(counterTag, /^<p\b/, "counter referenced by aria-describedby should be the counter <p>");
});

test("the bio counter is rendered exactly once", () => {
  const counters = source.match(/characters<\/p>|\/160 characters/g) || [];
  assert.equal(counters.length, 1, "expected a single bio character counter");
});
