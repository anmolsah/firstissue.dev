// Programmatic SEO generator — Phase 1 (languages).
//
// Runs AFTER `vite build`. For each language in scripts/seo/languages.mjs it
// queries the live GitHub Search API for open beginner-friendly issues, then
// writes a fully static, crawlable HTML landing page into the build output:
//
//   dist/good-first-issues/                 -> hub page
//   dist/good-first-issues/<slug>/index.html-> per-language page
//   dist/sitemap-good-first-issues.xml      -> sitemap for these pages
//
import { createServer } from "vite";
import { buildPageHtml } from "./seo/page-shell.mjs";
import { writeFile, mkdir, readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { LANGUAGES, LABELS, issuePageMeta, MAX_ISSUES } from "./seo/languages.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const OUT_DIR = path.join(ROOT, "dist");
const BASE = "good-first-issues";

const SITE = "https://firstissue.dev";
const TODAY = new Date().toISOString().slice(0, 10);
const GITHUB_TOKEN =
  process.env.SEO_GITHUB_TOKEN || process.env.GITHUB_TOKEN || "";

let unavailable = false;
let retriedRateLimit = false;

async function fetchIssuesForLanguage(lang) {
  if (unavailable || process.env.SEO_OFFLINE === "1") return [];
  const labels = LABELS.map(label => '"' + label + '"').join(",");
  const q = `state:open type:issue label:${labels} language:${lang.gh} is:public no:assignee -linked:pr archived:false -label:duplicate -label:invalid`;
  const params = new URLSearchParams({ q, sort: "updated", order: "desc", per_page: "80" });
  const res = await fetch(`https://api.github.com/search/issues?${params}`, {
    signal: AbortSignal.timeout(10000),
    headers: {
      Accept: "application/vnd.github+json",
      "User-Agent": "firstissue.dev-seo-generator",
      ...(GITHUB_TOKEN ? { Authorization: `Bearer ${GITHUB_TOKEN}` } : {}),
    },
  });
  if (!res.ok) {
    const reset = Number(res.headers.get("x-ratelimit-reset")) * 1000;
    const wait = reset - Date.now() + 1500;
    if (!retriedRateLimit && res.headers.get("x-ratelimit-remaining") === "0" &&
        wait > 0 && wait <= 62000) {
      retriedRateLimit = true;
      console.warn("[seo] Waiting for the GitHub search limit to reset.");
      await new Promise(resolve => setTimeout(resolve, wait));
      return fetchIssuesForLanguage(lang);
    }
    unavailable = [401, 403, 429].includes(res.status);
    throw new Error("GitHub returned " + res.status);
  }

  const { items } = await res.json();
  const counts = new Map();
  const issues = [];
  for (const item of items) {
    const repo = item.repository_url.split("/").slice(-2).join("/");
    const age = (Date.now() - Date.parse(item.created_at)) / 86400000;
    if (item.assignee || (age > 90 && !item.comments) || counts.get(repo) >= 2) continue;
    counts.set(repo, (counts.get(repo) || 0) + 1);
    issues.push({
      id: item.id, title: item.title, number: item.number, repo,
      labels: item.labels.map(l => l.name).filter(Boolean),
      comments: item.comments || 0,
    });
    if (issues.length === MAX_ISSUES) break;
  }
  return issues;
}

export function renderSitemap(generated) {
  const urls = [
    { loc: `${SITE}/${BASE}`, priority: "0.8" },
    ...generated.map((g) => ({ loc: `${SITE}/${BASE}/${g.slug}`, priority: "0.7" })),
  ];
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls
  .map(
    (u) => `  <url><loc>${u.loc}</loc><lastmod>${TODAY}</lastmod><changefreq>daily</changefreq><priority>${u.priority}</priority></url>`
  )
  .join("\n")}
</urlset>
`;
}

// Keep the directory broad, but feature issues explicitly marked for first-time contributors.
export function featuredIssues(issues) {
  const starter = label => /^good[ -]first[ -]issue$/i.test(label);
  return issues
    .filter(issue => issue.labels.some(starter))
    .slice(0, 6)
    .map(issue => ({
      ...issue,
      labels: [...issue.labels].sort((a, b) => Number(starter(b)) - Number(starter(a))),
    }));
}

async function main() {
  if (!existsSync(OUT_DIR)) throw new Error("Run vite build first");
  // Keep the built assets and current branding, remove homepage-only content.
  const template = (await readFile(path.join(OUT_DIR, "index.html"), "utf8"))
    .replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/gi, "")
    .replace(/<noscript>[\s\S]*?<\/noscript>/gi, "");
  const server = await createServer({
    root: ROOT, configFile: false, appType: "custom",
    ssr: { resolve: { externalConditions: ["node", "module-sync"] } },
    server: { middlewareMode: true, hmr: false, watch: null },
    optimizeDeps: { noDiscovery: true },
  });
  try {
    const { render } = await server.ssrLoadModule("/scripts/seo/render.jsx");
    const featured = [];
    for (const lang of [null, ...LANGUAGES]) {
      const routePath = "/" + BASE + (lang ? "/" + lang.slug : "");
      const snapshot = {};
      if (lang) {
        try {
          const issues = await fetchIssuesForLanguage(lang);
          if (issues.length) {
            Object.assign(snapshot, { slug: lang.slug, date: TODAY, issues });
            const cards = featuredIssues(issues);
            if (cards.length) featured.push({ slug: lang.slug, issues: cards });
          }
        } catch (error) {
          console.warn("[seo]", lang.slug, error.message, "Using Explore links.");
          if (error.name === "TimeoutError" || error.cause?.code) unavailable = true;
        }
      }
      const html = buildPageHtml(template, {
        ...issuePageMeta(routePath), routePath, appBody: true,
        bodyHtml: render(routePath, snapshot),
      });
      const payload = JSON.stringify(snapshot).replace(/</g, "\\u003c");
      const dir = path.join(OUT_DIR, routePath);
      await mkdir(dir, { recursive: true });
      await writeFile(path.join(dir, "index.html"), html.replace("</body>", () =>
        `<script type="application/json" id="issue-snapshot">${payload}</script></body>`));
      console.log("[seo]", routePath, snapshot.issues?.length ?? "");
    }
    // Preserve the actual collection date when GitHub returns no starter issues.
    const feed = featured.length
      ? { date: TODAY, featured }
      : JSON.parse(await readFile(path.join(ROOT, "src/data/featured-issues.json"), "utf8"));
    if (!featured.length) console.warn("[seo] Using saved featured issues from", feed.date);
    await writeFile(path.join(OUT_DIR, "featured-issues.json"), JSON.stringify(feed));
    await writeFile(path.join(OUT_DIR, "sitemap-good-first-issues.xml"), renderSitemap(LANGUAGES));
  } finally {
    await server.close();
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  await main();
}
