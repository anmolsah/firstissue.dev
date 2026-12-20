// Run after npm run build. Works with or without GitHub connectivity.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { LANGUAGES, issuePageMeta } from "./languages.mjs";
import { parseIssueTarget } from "../../src/utils/issueDeepLink.js";

const dist = new URL("../../dist/", import.meta.url);
const read = file => readFile(new URL(file, dist), "utf8");
const sitemap = await read("sitemap-good-first-issues.xml");
const base = "good-first-issues";
const hub = await read(base + "/index.html");
for (const lang of [null, ...LANGUAGES]) {
  const path = lang ? base + "/" + lang.slug : base;
  const canonical = "https://firstissue.dev/" + path;
  const html = await read(path + "/index.html");
  const meta = issuePageMeta("/" + path);
  assert.ok(sitemap.includes(`<loc>${canonical}</loc>`), path);
  assert.ok(html.includes(`<link rel="canonical" href="${canonical}"`), path);
  assert.ok(html.includes(`<title>${meta.title}</title>`), path);
  assert.ok(html.includes(`name="description" content="${meta.description}"`), path);
  assert.ok(html.includes('aria-label="Primary navigation"'), path);
  assert.ok(html.includes('aria-label="Footer navigation"'), path);
  assert.doesNotMatch(html, /logo001\.png|noindex/i);
  assert.equal(html.match(/<h1\b/g)?.length, 1, path);
  const schemas = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
  assert.equal(schemas.length, 1, path);
  const graph = JSON.parse(schemas[0][1])["@graph"];
  assert.equal(graph[0].itemListElement.at(-1).item, canonical);
  if (!lang) continue;
  assert.ok(hub.includes(`href="/${path}"`), path);
  assert.ok(html.includes(`href="/explore?language=${encodeURIComponent(lang.gh)}"`), path);
  assert.doesNotMatch(html, /github\.com\/(?:issues\?|[\w.-]+\/[\w.-]+\/issues\/\d+)/i, path);
  const snapshot = JSON.parse(html.match(/id="issue-snapshot">([\s\S]*?)<\/script>/)[1]);
  const count = snapshot.issues?.length ?? 0;
  assert.equal(html.match(/<article\b/g)?.length ?? 0, count, path);
  assert.equal(graph[1]?.numberOfItems ?? 0, count, path);
  if (count) assert.equal(snapshot.slug, lang.slug);
  for (const [i, issue] of (snapshot.issues || []).entries()) {
    const id = "issue-" + issue.id;
    const article = html.split(`id="${id}"`)[1]?.split("</article>")[0];
    const href = article?.match(/href="([^"]+)"/)?.[1].replaceAll("&amp;", "&");
    assert.ok(href?.startsWith("/explore?"), id);
    const target = parseIssueTarget(new URL(href, canonical).search);
    assert.equal(target?.repo, issue.repo, id);
    assert.equal(target?.number, issue.number, id);
    assert.equal(graph[1].itemListElement[i].url, canonical + "#" + id);
  }
}
console.log(`Verified the hub and ${LANGUAGES.length} language pages.`);
