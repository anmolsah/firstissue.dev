import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// AddProjectModal imports the Supabase client at module load, so the component
// is checked through its source: the note textarea must expose a live counter
// as its accessible description.
const source = readFileSync(
  new URL("../AddProjectModal.jsx", import.meta.url),
  "utf8",
);

test("contributor note textarea is described by its character counter", () => {
  const textarea = source.match(/<textarea\s(?:(?!\/>)[\s\S])*?id="submit-repo-note"[\s\S]*?\/>/);
  assert.ok(textarea, "note textarea with id submit-repo-note not found");

  const describedBy = textarea[0].match(/aria-describedby="([^"]+)"/);
  assert.ok(
    describedBy,
    "note textarea must set aria-describedby to the character counter",
  );

  const counterId = describedBy[1];
  const counter = source.match(
    new RegExp(`<p\\s[^>]*id="${counterId}"[^>]*>\\s*\\{note\\.length\\}/300 characters\\s*</p>`, "s"),
  );
  assert.ok(
    counter,
    `counter #${counterId} must render {note.length}/300 characters below the textarea`,
  );
});

test("contributor note keeps its 300-character limit", () => {
  assert.match(
    source,
    /id="submit-repo-note"[\s\S]*?maxLength=\{300\}/,
  );
});
