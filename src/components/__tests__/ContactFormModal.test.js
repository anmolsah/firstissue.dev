import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const source = await readFile(
  new URL("../ContactFormModal.jsx", import.meta.url),
  "utf8",
);

test("contact dialog moves focus to the name field on open", () => {
  assert.match(
    source,
    /nameInputRef\.current\?\.focus\(\)/,
    "contact dialog should move focus to the name field when it opens",
  );
});

test("contact dialog restores focus to the opener when it closes", () => {
  assert.match(
    source,
    /opener\.isConnected[\s\S]*opener\.focus\(\)/,
    "contact dialog should restore focus to the opener on close",
  );
});

test("contact dialog keeps Tab and Shift+Tab inside the dialog", () => {
  assert.match(
    source,
    /event\.key !== "Tab"[\s\S]*event\.shiftKey[\s\S]*last\.focus\(\)[\s\S]*first\.focus\(\)/,
    "contact dialog should wrap Tab and Shift+Tab focus inside the dialog",
  );
});

test("contact dialog closes on Escape only when idle", () => {
  assert.match(
    source,
    /event\.key === "Escape"[\s\S]*isSubmitting\) return;[\s\S]*onClose\(\)/,
    "contact dialog should close on Escape unless a submission is pending",
  );
});
