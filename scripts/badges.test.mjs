import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import { createServer } from "vite";

test("badge artwork, profile and public sharing", async (t) => {
  const vite = await createServer({
    configFile: false,
    appType: "custom",
    ssr: { resolve: { externalConditions: ["node", "module-sync"] } },
    esbuild: { jsx: "automatic" },
    server: { middlewareMode: true, hmr: false, watch: null },
    optimizeDeps: { noDiscovery: true },
    plugins: [{
      name: "offline-badge-test",
      load(id) {
        if (id.endsWith("/lib/supabase.js")) return "export const supabase = {}";
      },
    }],
  });
  t.after(() => vite.close());

  const { ALL_BADGES } = await vite.ssrLoadModule("/src/utils/badgeSystem.js");
  const { default: Showcase } = await vite.ssrLoadModule("/src/pages/BadgeShowcasePage.jsx");
  const { default: Section } = await vite.ssrLoadModule("/src/components/BadgesSection.jsx");
  const { default: Share } = await vite.ssrLoadModule("/src/components/BadgeShareModal.jsx");
  const page = (path) => renderToStaticMarkup(
    h(MemoryRouter, { initialEntries: [path] },
      h(Routes, null, h(Route, { path: "/badges/:badgeId?", element: h(Showcase) })))
  );
  const gallery = page("/badges");
  const ids = new Set();
  for (const badge of ALL_BADGES) {
    assert.ok(!ids.has(badge.id), badge.id);
    ids.add(badge.id);
    const svg = await readFile("public" + badge.image, "utf8");
    assert.ok(svg.includes(badge.name), badge.id);
    assert.doesNotMatch(svg, /undefined|NaN|<script|href=/);
    assert.ok(gallery.includes('href="/badges/' + badge.id + '"'));
    assert.ok(gallery.includes('src="' + badge.image + '"'));
    const detail = page("/badges/" + badge.id + "?u=fake-owner");
    assert.ok(detail.includes(badge.criteria.narrative), badge.id);
    assert.doesNotMatch(detail, /fake-owner|Earned by|Verified Milestone/);
  }

  const profile = renderToStaticMarkup(h(Section, { stats: { total: 1, merged: 1 } }));
  assert.match(profile, /First Merge/);
  assert.match(profile, />Earned /);
  assert.match(profile, />Locked</);
  const badge = ALL_BADGES.find((entry) => entry.id === "first-merge");
  const shared = renderToStaticMarkup(h(Share, { badge, username: "sample-dev" }));
  assert.match(shared, /Earned by @sample-dev/);
  assert.match(shared, /utm_medium=readme/);
  assert.doesNotMatch(shared, /https:[^\s<]*sample-dev/);
});
