import test from "node:test";
import assert from "node:assert/strict";
import {
  buildContributorSnippet,
  createPreviewContributorId,
  DEFAULT_CONTRIBUTOR_MESSAGE,
  DEFAULT_CONTRIBUTOR_NAME,
} from "../contributorSnippet.js";

const base = {
  id: "4821",
  name: "Ada Lovelace",
  github: "ada",
  message: "Excited to make my first open source contribution.",
  joinedAt: "2026-12-26",
};

test("keeps the existing field order, values and indentation for plain input", () => {
  const expected = `  {
    "id": "4821",
    "name": "Ada Lovelace",
    "github": "ada",
    "avatar": "https://github.com/ada.png",
    "role": "Contributor",
    "message": "Excited to make my first open source contribution.",
    "joinedAt": "2026-12-26",
    "branch": "center"
  }`;
  assert.equal(buildContributorSnippet(base), expected);
});

test("round-trips quotes, backslashes, Unicode and control characters", () => {
  const cases = [
    { name: 'Ada "The Countess" Lovelace', message: 'My first "hello" PR' },
    { name: "C:\\Users\\ada", message: "Trailing backslash \\" },
    { name: "José Núñez", message: "Привет, 世界! 🌱🚀" },
    { name: "Line\nBreak", message: "Tab\there and a \u0007 bell" },
    { name: "</script><b>x</b>", message: "{\"injected\": true}, \"x\": \"" },
  ];
  for (const fields of cases) {
    const snippet = buildContributorSnippet({ ...base, ...fields });
    const parsed = JSON.parse(snippet);
    assert.equal(parsed.name, fields.name.trim());
    assert.equal(parsed.message, fields.message.trim());
    assert.deepEqual(Object.keys(parsed), [
      "id", "name", "github", "avatar", "role", "message", "joinedAt", "branch",
    ]);
  }
});

test("falls back to the defaults for empty or whitespace-only fields", () => {
  for (const blank of ["", "   ", "\n\t", undefined]) {
    const parsed = JSON.parse(buildContributorSnippet({ ...base, name: blank, message: blank }));
    assert.equal(parsed.name, DEFAULT_CONTRIBUTOR_NAME);
    assert.equal(parsed.message, DEFAULT_CONTRIBUTOR_MESSAGE);
  }
});

test("trims surrounding whitespace but keeps inner spacing", () => {
  const parsed = JSON.parse(
    buildContributorSnippet({ ...base, name: "  Ada  Lovelace ", message: " hi  there " }),
  );
  assert.equal(parsed.name, "Ada  Lovelace");
  assert.equal(parsed.message, "hi  there");
});

test("can be appended to the contributors array as valid JSON", () => {
  const snippet = buildContributorSnippet({ ...base, message: 'Say "hi" \\o/' });
  const existing = `  {\n    "id": "1",\n    "name": "Maintainer"\n  }`;
  const file = `[\n${existing},\n${snippet}\n]`;
  const parsed = JSON.parse(file);
  assert.equal(parsed.length, 2);
  assert.equal(parsed[1].message, 'Say "hi" \\o/');
});

test("preview IDs are the last four digits of the timestamp", () => {
  assert.equal(createPreviewContributorId(1766745600123), "0123");
  assert.match(createPreviewContributorId(), /^\d{4}$/);
});
