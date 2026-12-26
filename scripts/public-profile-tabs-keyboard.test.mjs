import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const src = readFileSync("src/pages/PublicProfilePage.jsx", "utf8");
const body = (src.match(/const handleTabKeyDown = \(e\) => \{([\s\S]*?)\n  \};/) || [])[1] || "";

// Runs the page's own handler against a stand-in tab strip.
const press = (key, activeTab, extra = {}) => {
  const tabs = ["a", "b", "c"].map((k) => ({ key: k }));
  const result = { selected: null, focused: null, prevented: false };
  const children = tabs.map((tab) => ({
    focus: () => (result.focused = tab.key),
    scrollIntoView: () => {},
  }));
  const event = { key, currentTarget: { children }, preventDefault: () => (result.prevented = true), ...extra };
  new Function("e", "tabs", "activeTab", "setActiveTab", body)(event, tabs, activeTab, (k) => (result.selected = k));
  return result;
};

test("arrow keys, Home and End move selection and focus together", () => {
  assert.ok(body, "handleTabKeyDown not found");
  for (const [key, from, to] of [
    ["ArrowRight", "a", "b"],
    ["ArrowRight", "c", "a"],
    ["ArrowLeft", "b", "a"],
    ["ArrowLeft", "a", "c"],
    ["Home", "c", "a"],
    ["End", "a", "c"],
  ]) {
    assert.deepEqual(press(key, from), { selected: to, focused: to, prevented: true }, `${key} from ${from}`);
  }
});

test("Tab and browser shortcuts are left alone", () => {
  const untouched = { selected: null, focused: null, prevented: false };
  assert.deepEqual(press("Tab", "a"), untouched);
  assert.deepEqual(press("ArrowLeft", "b", { altKey: true }), untouched);
  assert.deepEqual(press("ArrowRight", "b", { metaKey: true }), untouched);
});

test("only the active tab is a tab stop", () => {
  assert.match(src, /role="tablist"[^>]*onKeyDown=\{handleTabKeyDown\}/);
  assert.match(src, /role="tab"[\s\S]*?tabIndex=\{isActive \? 0 : -1\}/);
});
