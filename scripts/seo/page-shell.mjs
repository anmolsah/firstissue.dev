const SITE_URL = "https://firstissue.dev";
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

export function buildPageHtml(templateHtml, { routePath, title, description, bodyHtml, jsonLd = null, appBody = false }) {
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

  const wrappedBody = appBody ? `<div id="root">${bodyHtml}</div>` : `<div id="root"><main style="font-family:system-ui,-apple-system,sans-serif;max-width:860px;margin:0 auto;padding:48px 20px;color:var(--text-primary);background:var(--bg-ground);line-height:1.65"><nav aria-label="Breadcrumb" style="margin-bottom:20px;font-size:13px"><a href="/" style="color:var(--accent)"><img src="/logo.svg" alt="" width="28" height="28" /> FirstIssue.dev</a> · <a href="/explore" style="color:var(--text-secondary)">Explore</a> · <a href="/good-first-issues" style="color:var(--text-secondary)">Good First Issues</a> · <a href="/docs" style="color:var(--text-secondary)">Docs</a> · <a href="/support" style="color:var(--text-secondary)">Pricing</a></nav>${bodyHtml}</main></div>`;

  html = html.replace('<div id="root"></div>', () => wrappedBody);
  return html;
}
