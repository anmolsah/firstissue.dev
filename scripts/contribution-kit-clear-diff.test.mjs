import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const src = readFileSync("src/components/ContributionKitModal.jsx", "utf8");

// Body of the clearDiff handler inside PreSubmitReview.
const clearBody = (src.match(/const clearDiff = \(\) => \{([\s\S]*?)\n  \};/) || [])[1] || "";

test("PreSubmitReview renders a Clear diff button only when the textarea has text", () => {
  assert.ok(src.includes("Clear diff"), "Clear diff button is missing from PreSubmitReview");
  assert.match(src, /\{diff && \(\s*<button[\s\S]*?Clear diff/, "Clear diff button must be conditional on diff text");
});

test("Clear diff is disabled while a review is running", () => {
  assert.match(src, /onClick=\{clearDiff\}\s*disabled=\{loading\}/, "Clear diff button must be disabled while loading");
  assert.match(clearBody, /if \(loading\) return;/, "clearDiff must refuse to run while loading");
});

test("clearDiff empties the textarea, resets the review and restores focus", () => {
  assert.ok(clearBody.length > 0, "clearDiff handler not found");
  assert.match(clearBody, /setDiff\(""\)/, "clearDiff must empty the diff");
  assert.match(clearBody, /setReview\(null\)/, "clearDiff must reset the review");
  assert.match(clearBody, /textareaRef\.current\?\.focus\(\)/, "clearDiff must restore focus to the textarea");
  assert.match(src, /ref=\{textareaRef\}/, "textarea must be attached to textareaRef");
});

test("clearDiff never calls the review API", () => {
  assert.ok(!/reviewDiff|runReview/.test(clearBody), "clearDiff must not submit a review");
});
