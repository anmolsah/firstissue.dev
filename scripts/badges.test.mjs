import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import { createServer } from "vite";

test("only the owner can generate a verified PNG and share link", async (t) => {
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
        if (id.endsWith("/contexts/AuthContext.jsx")) return "export const useAuth = () => ({})";
      },
    }],
  });
  t.after(() => vite.close());

  const { ALL_BADGES } = await vite.ssrLoadModule("/src/utils/badgeSystem.js");
  const { default: Showcase } = await vite.ssrLoadModule("/src/pages/BadgeShowcasePage.jsx");
  const { default: Section } = await vite.ssrLoadModule("/src/components/BadgesSection.jsx");
  const { default: Share } = await vite.ssrLoadModule("/src/components/BadgeShareModal.jsx");
  const { supabase } = await vite.ssrLoadModule("/src/lib/supabase.js");
  const { verifyCredential } = await vite.ssrLoadModule("/src/services/badgeCredentials.js");
  const { downloadBadgePng } = await vite.ssrLoadModule("/src/utils/downloadBadge.js");
  const page = (path) => renderToStaticMarkup(
    h(MemoryRouter, { initialEntries: [path] },
      h(Routes, null, h(Route, { path: "/badges/:badgeId?", element: h(Showcase) })))
  );
  const gallery = page("/badges");
  const migration = await readFile("supabase/migrations/20261227_badge_summary.sql", "utf8");
  const ids = new Set();
  for (const badge of ALL_BADGES) {
    assert.ok(migration.includes(`then '${badge.id}' end`), badge.id);
    assert.ok(!ids.has(badge.id), badge.id);
    ids.add(badge.id);
    const svg = await readFile("public" + badge.image, "utf8");
    assert.ok(svg.includes(badge.name), badge.id);
    assert.doesNotMatch(svg, /undefined|NaN|<script|href=/);
    assert.ok(gallery.includes('href="/badges/' + badge.id + '"'));
    assert.ok(gallery.includes('src="' + badge.image + '"'));
    const detail = page("/badges/" + badge.id + "?u=fake-owner");
    assert.ok(detail.includes(badge.criteria.narrative), badge.id);
    assert.doesNotMatch(detail, /fake-owner|Earned by|Verified Milestone|Download PNG|Share badge|Create verification link/);
    assert.match(detail, /Sign in to check your badge/);
  }

  const profile = renderToStaticMarkup(h(Section, { summary: { earnedBadges: [{ id: "first-merge" }] } }));
  assert.match(profile, /First Merge/);
  assert.match(profile, /1 of 20 badges earned/);
  const unknown = renderToStaticMarkup(h(Section, { summary: { earnedBadges: null, error: true } }));
  assert.match(unknown, /Badge status unavailable/);
  assert.doesNotMatch(unknown, /0 of 20|>Locked<|Next Milestone/);
  const { fetchBadgeSummary } = await vite.ssrLoadModule("/src/services/badgeCredentials.js");
  let requests = 0;
  supabase.rpc = async name => {
    requests++;
    assert.equal(name, "my_badge_summary");
    return { data: { "first-merge": null } };
  };
  assert.deepEqual(await fetchBadgeSummary(ALL_BADGES), { "first-merge": null });
  assert.equal(requests, 1);
  supabase.rpc = async () => ({ error: new Error("offline") });
  await assert.rejects(fetchBadgeSummary(ALL_BADGES), /offline/);
  supabase.rpc = async (name, args) => {
    if (name === "my_badge_summary") return { error: { code: "PGRST202" } };
    assert.equal(args.p_action, "status");
    return { data: { username: "sample", badge_id: args.p_badge_id, earned: args.p_badge_id === "pow-1" } };
  };
  assert.deepEqual(await fetchBadgeSummary(ALL_BADGES), { "pow-1": null });
  assert.match(profile, />Earned /);
  assert.match(profile, />Locked</);
  const badge = ALL_BADGES.find((entry) => entry.id === "first-merge");
  const id = "74607098-e39b-406c-a80b-c34371020156";
  const credential = { username: "sample-dev", badge_id: badge.id, earned: true, verification_id: id };
  for (const invalid of [undefined, { ...credential, earned: false },
    { ...credential, badge_id: "pow-20" }, { ...credential, verification_id: null }]) {
    assert.equal(renderToStaticMarkup(h(Share, { badge, credential: invalid })), "");
  }
  const shared = renderToStaticMarkup(h(Share, { badge, credential }));
  assert.match(shared, /Earned by @sample-dev/);
  assert.match(shared, /utm_medium=readme/);
  assert.ok(shared.includes("https://firstissue.dev/verify/" + id));
  assert.match(shared, /Download PNG/);
  assert.match(shared, /Revoke verification link/);
  assert.doesNotMatch(shared, /https:[^\s<]*sample-dev/);

  assert.equal(await verifyCredential("not-a-valid-id"), null);
  supabase.rpc = async (name, args) => {
    assert.equal(name, "my_badge_credential");
    assert.deepEqual(args, { p_badge_id: badge.id, p_action: "download", p_verification_id: id });
    return { error: new Error("Not the owner") };
  };
  await assert.rejects(downloadBadgePng(badge, id), /Not the owner/);
  supabase.rpc = async () => ({ data: { ...credential, verification_id: null } });
  await assert.rejects(downloadBadgePng(badge, id), /Unable to confirm/);

  // A successful export must carry the same server-issued link and identity.
  const labels = [];
  let clicked = false;
  const original = { Image: globalThis.Image, document: globalThis.document };
  t.after(() => Object.assign(globalThis, original));
  globalThis.Image = class { async decode() {} };
  globalThis.document = {
    body: { appendChild() {} },
    createElement(tag) {
      if (tag === "a") return { click() { clicked = true; }, remove() {} };
      assert.equal(tag, "canvas");
      return {
        getContext: () => ({
          fillRect() {}, strokeRect() {}, drawImage() {}, fillText(value) { labels.push(value); },
        }),
        toDataURL: () => "data:image/png,fixture",
      };
    },
  };
  supabase.rpc = async () => ({ data: credential });
  await downloadBadgePng(badge, id);
  assert.ok(clicked);
  assert.ok(labels.includes("Earned by @sample-dev"));
  assert.ok(labels.includes("https://firstissue.dev/verify/" + id));
});
