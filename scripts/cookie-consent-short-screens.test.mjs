import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const src = readFileSync("src/components/CookieConsent.jsx", "utf8");
const [, banner = "", card = ""] =
  src.match(/aria-label="Cookie preferences"\s*className="([^"]*)"\s*>\s*<div className="([^"]*)"/) || [];

test("the banner keeps clear of the bottom safe area", () => {
  assert.match(banner, /\bbottom-\[max\(1rem,env\(safe-area-inset-bottom\)\)\]/);
});

test("the card is limited to the viewport height and scrolls inside", () => {
  assert.match(card, /\bmax-h-\[calc\(100dvh-1rem-max\(1rem,env\(safe-area-inset-bottom\)\)\)\]/);
  assert.match(card, /\boverflow-y-auto\b/);
});

test("the choices wrap instead of overflowing sideways with enlarged text", () => {
  assert.match(src, /className="flex flex-wrap [^"]*">\s*<button\s+type="button"\s+onClick=\{handleDecline\}/);
});

test("both choices, the Privacy Policy link, storage values and delay are unchanged", () => {
  assert.match(src, /onClick=\{handleDecline\}[\s\S]*?Essential only/);
  assert.match(src, /onClick=\{handleAccept\}[\s\S]*?Accept/);
  assert.match(src, /to="\/privacy"/);
  assert.match(src, /setItem\("cookie-consent", "accepted"\)/);
  assert.match(src, /setItem\("cookie-consent", "declined"\)/);
  assert.match(src, /setIsVisible\(true\);\s*\}, 1500\)/);
});
