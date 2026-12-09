/**
 * Static HTML Pre-Renderer for Public SPA Routes
 *
 * Runs AFTER `vite build` (alongside `generate-seo-pages.mjs`).
 * Reads `dist/index.html` as the base shell — preserving the hashed Vite JS/CSS
 * bundles so human visitors still get the full interactive React app — and emits
 * `dist/<route>/index.html` with:
 *   1. Route-specific <title>, <meta name="description">, <link rel="canonical">,
 *      Open Graph, and Twitter tags.
 *   2. Real semantic HTML inside <div id="root">...</div> so Googlebot and AI
 *      crawlers index the full content without waiting for JS execution
 *      (React 19 `createRoot` cleanly replaces `#root` contents on mount).
 *   3. An up-to-date `dist/sitemap.xml` covering all public routes & docs.
 */

import { readFile, writeFile, mkdir, readdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseDocMarkdown } from "../src/utils/docMarkdownParser.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const DIST_DIR = path.join(ROOT, "dist");
const DOCS_DIR = path.join(ROOT, "firstissue-doc");
const SITE_URL = "https://firstissue.dev";
const TODAY = new Date().toISOString().slice(0, 10);

function esc(str = "") {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function replaceMetaTag(html, regex, replacement) {
  return regex.test(html) ? html.replace(regex, replacement) : html;
}

function renderBlocksToHtml(blocks = []) {
  return blocks
    .map((block) => {
      if (!block) return "";
      switch (block.type) {
        case "heading":
          return `<h2>${esc(block.text || "")}</h2>`;
        case "paragraph":
          return `<p>${esc(block.text || "")}</p>`;
        case "list": {
          const tag = block.ordered ? "ol" : "ul";
          const items = (block.items || [])
            .map((item) => `<li>${esc(typeof item === "string" ? item : item?.text || "")}</li>`)
            .join("");
          return `<${tag}>${items}</${tag}>`;
        }
        case "code":
          return `<pre><code>${esc(block.code || "")}</code></pre>`;
        case "callout":
          return `<aside><strong>${esc(block.title || block.variant || "Note")}</strong>: ${esc(block.text || "")}</aside>`;
        case "diagram":
          return `<figure><figcaption>${esc(block.caption || block.alt || "")}</figcaption></figure>`;
        default:
          return "";
      }
    })
    .filter(Boolean)
    .join("\n");
}

function buildPageHtml(templateHtml, { routePath, title, description, bodyHtml, jsonLd = null }) {
  const cleanPath = routePath === "/" ? "/" : `/${routePath.replace(/^\/+|\/+$/g, "")}`;
  const canonicalUrl = `${SITE_URL}${cleanPath}`;

  let html = templateHtml;

  html = replaceMetaTag(html, /<title>[\s\S]*?<\/title>/i, `<title>${esc(title)}</title>`);
  html = replaceMetaTag(
    html,
    /<meta\s+name="title"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="title" content="${esc(title)}" />`
  );
  html = replaceMetaTag(
    html,
    /<meta\s+name="description"\s+content="[\s\S]*?"\s*\/?>/i,
    `<meta name="description" content="${esc(description)}" />`
  );
  html = replaceMetaTag(
    html,
    /<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/i,
    `<link rel="canonical" href="${esc(canonicalUrl)}" />`
  );
  html = replaceMetaTag(
    html,
    /<meta\s+property="og:url"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:url" content="${esc(canonicalUrl)}" />`
  );
  html = replaceMetaTag(
    html,
    /<meta\s+property="og:title"\s+content="[\s\S]*?"\s*\/?>/i,
    `<meta property="og:title" content="${esc(title)}" />`
  );
  html = replaceMetaTag(
    html,
    /<meta\s+property="og:description"\s+content="[\s\S]*?"\s*\/?>/i,
    `<meta property="og:description" content="${esc(description)}" />`
  );
  html = replaceMetaTag(
    html,
    /<meta\s+name="twitter:url"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="twitter:url" content="${esc(canonicalUrl)}" />`
  );
  html = replaceMetaTag(
    html,
    /<meta\s+name="twitter:title"\s+content="[\s\S]*?"\s*\/?>/i,
    `<meta name="twitter:title" content="${esc(title)}" />`
  );
  html = replaceMetaTag(
    html,
    /<meta\s+name="twitter:description"\s+content="[\s\S]*?"\s*\/?>/i,
    `<meta name="twitter:description" content="${esc(description)}" />`
  );

  if (jsonLd) {
    const ldTag = `<script type="application/ld+json">${JSON.stringify(jsonLd)}</script>\n  </head>`;
    html = html.replace("</head>", ldTag);
  }

  const wrappedBody = `<div id="root"><main style="font-family:system-ui,-apple-system,sans-serif;max-width:860px;margin:0 auto;padding:48px 20px;color:#F4F4F0;background:#0F0F0F;line-height:1.65"><nav aria-label="Breadcrumb" style="margin-bottom:20px;font-size:13px"><a href="/" style="color:#DAFA9C">FirstIssue.dev</a> · <a href="/explore" style="color:#A8ADB6">Explore</a> · <a href="/good-first-issues" style="color:#A8ADB6">Good First Issues</a> · <a href="/docs" style="color:#A8ADB6">Docs</a> · <a href="/support" style="color:#A8ADB6">Pricing</a></nav>${bodyHtml}</main></div>`;

  html = html.replace('<div id="root"></div>', wrappedBody);
  return html;
}

async function writeRoute(templateHtml, routeConfig) {
  const relDir = routeConfig.routePath.replace(/^\/+|\/+$/g, "");
  if (!relDir) return;
  const outDir = path.join(DIST_DIR, relDir);
  await mkdir(outDir, { recursive: true });
  const html = buildPageHtml(templateHtml, routeConfig);
  await writeFile(path.join(outDir, "index.html"), html, "utf8");
}

async function loadDocsSections() {
  if (!existsSync(DOCS_DIR)) return [];
  const entries = await readdir(DOCS_DIR, { withFileTypes: true });
  const sections = [];

  for (const entry of entries) {
    if (!entry.isDirectory() || entry.name.startsWith("_") || entry.name.startsWith(".")) {
      continue;
    }
    const sectionSlug = entry.name;
    const sectionDir = path.join(DOCS_DIR, sectionSlug);
    const metaPath = path.join(sectionDir, "_section.json");
    let meta = {};
    if (existsSync(metaPath)) {
      try {
        meta = JSON.parse(await readFile(metaPath, "utf8"));
      } catch {
        // ignore invalid section json
      }
    }

    const files = await readdir(sectionDir, { withFileTypes: true });
    const articles = [];
    for (const f of files) {
      if (!f.isFile() || !f.name.endsWith(".md") || f.name.toUpperCase() === "README.MD") {
        continue;
      }
      const articleSlug = f.name.replace(/\.md$/i, "");
      const raw = await readFile(path.join(sectionDir, f.name), "utf8");
      const parsed = parseDocMarkdown(raw, articleSlug);
      articles.push({
        slug: articleSlug,
        ...parsed,
      });
    }

    articles.sort((a, b) => (a.order ?? 999) - (b.order ?? 999) || a.title.localeCompare(b.title));
    sections.push({
      slug: sectionSlug,
      title: meta.title || sectionSlug,
      description: meta.description || "",
      order: typeof meta.order === "number" ? meta.order : 999,
      articles,
    });
  }

  sections.sort((a, b) => a.order - b.order || a.title.localeCompare(b.title));
  return sections;
}

function buildSitemapXml(routes) {
  const urlEntries = routes
    .map(
      (r) => `  <url>
    <loc>${SITE_URL}${r.routePath === "/" ? "/" : r.routePath}</loc>
    <lastmod>${TODAY}</lastmod>
    <changefreq>${r.changefreq || "weekly"}</changefreq>
    <priority>${r.priority || "0.7"}</priority>
  </url>`
    )
    .join("\n");

  return `<?xml version="1.0" encoding="UTF-8" ?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urlEntries}
</urlset>
`;
}

async function main() {
  const indexHtmlPath = path.join(DIST_DIR, "index.html");
  if (!existsSync(indexHtmlPath)) {
    console.warn(`[prerender] ${indexHtmlPath} not found — run vite build first. Skipping.`);
    return;
  }

  const templateHtml = await readFile(indexHtmlPath, "utf8");
  const sections = await loadDocsSections();

  const staticPages = [
    {
      routePath: "/docs",
      title: "Open Source Contribution Docs & Guides | FirstIssue.dev",
      description:
        "Learn Git commands, GitHub issue labels, pull request etiquette, code reviews, GSoC roadmaps, and portfolio building for open-source contributors.",
      changefreq: "weekly",
      priority: "0.8",
      bodyHtml: `<h1>Open Source Contribution Docs &amp; Guides</h1>
<p>Complete guides for first-time contributors, students, and practicing developers—from your first fork and pull request to interactive rebase, GSoC, and Proof of Work portfolios.</p>
${sections
  .map(
    (s) => `<section style="margin-top:24px">
<h2><a href="/docs/${esc(s.slug)}" style="color:#DAFA9C">${esc(s.title)}</a></h2>
<p>${esc(s.description)}</p>
<ul>${s.articles
      .map((a) => `<li><a href="/docs/${esc(s.slug)}/${esc(a.slug)}" style="color:#F4F4F0">${esc(a.title)}</a></li>`)
      .join("")}</ul>
</section>`
  )
  .join("\n")}`,
    },
    {
      routePath: "/getting-started",
      title: "Getting Started with Open Source | FirstIssue.dev",
      description:
        "Step-by-step guide to finding your first GitHub issue, setting up a repo locally, and shipping your first merged pull request.",
      changefreq: "monthly",
      priority: "0.8",
      bodyHtml: `<h1>Getting Started with Open Source on FirstIssue.dev</h1>
<p>Find active, unclaimed beginner GitHub issues, inspect Repo Health, generate Contribution Kits with exact setup commands, and ship your first merged PR.</p>
<ul>
  <li><a href="/docs/getting-started/first-steps" style="color:#DAFA9C">Your First Open Source Contribution</a></li>
  <li><a href="/docs/getting-started/understanding-labels" style="color:#DAFA9C">Understanding GitHub Issue Labels</a></li>
  <li><a href="/docs/contribution-guide/workflow" style="color:#DAFA9C">Complete Fork &amp; Pull Request Workflow</a></li>
  <li><a href="/explore" style="color:#DAFA9C">Browse 1,420+ Ready Issues</a></li>
</ul>`,
    },
    {
      routePath: "/firstmate",
      title: "FirstMate AI Copilot for Open Source | FirstIssue.dev",
      description:
        "Get step-by-step AI guidance on unfamiliar codebases, Git workflows, local setup errors, and pull request reviews with FirstMate.",
      changefreq: "weekly",
      priority: "0.9",
      bodyHtml: `<h1>FirstMate AI Copilot for Open Source Contributors</h1>
<p>FirstMate helps you understand unfamiliar repositories, resolve Git &amp; local setup errors, draft clear pull request descriptions, and learn from community-verified solutions.</p>
<ul>
  <li>Free tier: 10 FirstMate AI Copilot messages per day.</li>
  <li>Supporter tier ($9/mo): Unlimited FirstMate AI Copilot messages plus full AI Smart Match and Pre-Submit Diff Review.</li>
</ul>`,
    },
    {
      routePath: "/contribution-book",
      title: "Open Source Contribution Book | FirstIssue.dev",
      description:
        "Follow seven exact Git steps to fork FirstIssue.dev, open your first PR, and plant your developer card on the live Contribution Tree.",
      changefreq: "weekly",
      priority: "0.8",
      bodyHtml: `<h1>The Contribution Book — Plant Your Leaf on the Contribution Tree</h1>
<p>Follow seven step-by-step Git commands to fork <code>anmolsah/firstissue.dev</code>, add your profile to <code>src/data/contributors.json</code>, and merge your first open-source pull request.</p>`,
    },
    {
      routePath: "/support",
      title: "Supporter Plan & Pricing ($0 Core · $9/mo) | FirstIssue.dev",
      description:
        "Core issue discovery, tracking, badges, and portfolios are free forever. Upgrade to Supporter ($9/mo) for unlimited AI Smart Match, Contribution Kits, and diff review.",
      changefreq: "monthly",
      priority: "0.8",
      bodyHtml: `<h1>FirstIssue.dev Pricing — $0 Core &amp; $9/mo Supporter</h1>
<p>Core discovery, Community Projects, GitHub contribution tracking, 21 Mozilla Open Badges, Proof of Work (up to 10 PRs), 2 full AI Smart Matches, 5 Contribution Kits/month, and 10 FirstMate messages/day are free forever.</p>
<p>Upgrade to Supporter ($9/mo) for unlimited AI Smart Match, unlimited Contribution Kits, Pre-Submit git diff review, unlimited FirstMate AI Copilot, and unlimited Proof of Work credentials.</p>`,
    },
    {
      routePath: "/privacy",
      title: "Privacy Policy | FirstIssue.dev",
      description:
        "How FirstIssue.dev handles your GitHub account data, preferences, and cookieless analytics.",
      changefreq: "yearly",
      priority: "0.3",
      bodyHtml: `<h1>Privacy Policy — FirstIssue.dev</h1>
<p>FirstIssue.dev uses GitHub OAuth for authentication and syncs public open-source contribution metadata to power your portfolio, badges, and Proof of Work credentials. Analytics use privacy-friendly, cookieless Umami tracking.</p>`,
    },
    {
      routePath: "/terms",
      title: "Terms of Service | FirstIssue.dev",
      description: "Terms of service for using FirstIssue.dev.",
      changefreq: "yearly",
      priority: "0.3",
      bodyHtml: `<h1>Terms of Service — FirstIssue.dev</h1>
<p>Terms governing the use of FirstIssue.dev issue discovery, AI Smart Match, Contribution Kits, Proof of Work verification, and Supporter subscriptions.</p>`,
    },
  ];

  // Add docs section pages + article pages
  for (const sec of sections) {
    staticPages.push({
      routePath: `/docs/${sec.slug}`,
      title: `${sec.title} | FirstIssue.dev Docs`,
      description: sec.description || `Browse ${sec.title} guides on FirstIssue.dev.`,
      changefreq: "monthly",
      priority: "0.7",
      bodyHtml: `<h1>${esc(sec.title)}</h1>
<p>${esc(sec.description)}</p>
<ul>${sec.articles
        .map((a) => `<li><a href="/docs/${esc(sec.slug)}/${esc(a.slug)}" style="color:#DAFA9C">${esc(a.title)}</a> — ${esc(a.description || a.readTime || "")}</li>`)
        .join("")}</ul>`,
    });

    for (const art of sec.articles) {
      const description =
        art.description ||
        `${art.title} — ${sec.title} guide for open-source contributors on FirstIssue.dev.`;
      staticPages.push({
        routePath: `/docs/${sec.slug}/${art.slug}`,
        title: `${art.title} — ${sec.title} | FirstIssue.dev Docs`,
        description,
        changefreq: "monthly",
        priority: "0.7",
        bodyHtml: `<article>
<p style="font-size:12px;color:#8C929C">${esc(sec.title)} · ${esc(art.readTime || "5 min read")}</p>
<h1>${esc(art.title)}</h1>
${renderBlocksToHtml(art.content)}
</article>`,
        jsonLd: {
          "@context": "https://schema.org",
          "@type": "TechArticle",
          headline: art.title,
          description,
          url: `${SITE_URL}/docs/${sec.slug}/${art.slug}`,
          author: { "@type": "Person", name: "Anmol Sah" },
          publisher: { "@type": "Organization", name: "FirstIssue.dev", url: SITE_URL },
        },
      });
    }
  }

  for (const page of staticPages) {
    await writeRoute(templateHtml, page);
  }

  // Write complete dist/sitemap.xml covering homepage, explore, good-first-issues hub, and all pre-rendered pages
  const sitemapRoutes = [
    { routePath: "/", changefreq: "daily", priority: "1.0" },
    { routePath: "/explore", changefreq: "daily", priority: "0.9" },
    { routePath: "/good-first-issues", changefreq: "daily", priority: "0.9" },
    ...staticPages.map((p) => ({
      routePath: p.routePath,
      changefreq: p.changefreq,
      priority: p.priority,
    })),
  ];

  await writeFile(path.join(DIST_DIR, "sitemap.xml"), buildSitemapXml(sitemapRoutes), "utf8");
  console.log(
    `[prerender] Generated ${staticPages.length} static route HTML files and updated dist/sitemap.xml (${sitemapRoutes.length} URLs).`
  );
}

main().catch((err) => {
  console.error("[prerender] Failed:", err);
  process.exit(1);
});
