/**
 * Lightweight per-route SEO metadata manager for SPA navigation.
 * Updates document.title, canonical URL, robots, description, and OG/Twitter tags
 * so search crawlers don't treat every SPA route as a duplicate of "/".
 */

const SITE_URL = "https://firstissue.dev";

function upsertMeta(selector, attrName, attrValue, content) {
  if (typeof document === "undefined" || !content) return;
  let el = document.head.querySelector(selector);
  if (!el) {
    el = document.createElement("meta");
    el.setAttribute(attrName, attrValue);
    document.head.appendChild(el);
  }
  el.setAttribute("content", content);
}

function upsertCanonical(href) {
  if (typeof document === "undefined" || !href) return;
  let link = document.head.querySelector('link[rel="canonical"]');
  if (!link) {
    link = document.createElement("link");
    link.setAttribute("rel", "canonical");
    document.head.appendChild(link);
  }
  link.setAttribute("href", href);
}

export function formatSlugTitle(slug = "") {
  return decodeURIComponent(String(slug))
    .replace(/[-_]+/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .trim();
}

export function applyRouteSeoMeta({
  title,
  description,
  canonicalPath = "/",
  noindex = false,
}) {
  if (typeof document === "undefined") return;

  const cleanPath =
    canonicalPath === "/"
      ? "/"
      : `/${String(canonicalPath || "").replace(/^\/+|\/+$/g, "")}`;
  const canonicalUrl = `${SITE_URL}${cleanPath === "/" ? "/" : cleanPath}`;

  if (title) {
    document.title = title;
    upsertMeta('meta[name="title"]', "name", "title", title);
    upsertMeta('meta[property="og:title"]', "property", "og:title", title);
    upsertMeta('meta[name="twitter:title"]', "name", "twitter:title", title);
  }

  if (description) {
    upsertMeta('meta[name="description"]', "name", "description", description);
    upsertMeta(
      'meta[property="og:description"]',
      "property",
      "og:description",
      description
    );
    upsertMeta(
      'meta[name="twitter:description"]',
      "name",
      "twitter:description",
      description
    );
  }

  upsertCanonical(canonicalUrl);
  upsertMeta('meta[property="og:url"]', "property", "og:url", canonicalUrl);
  upsertMeta('meta[name="twitter:url"]', "name", "twitter:url", canonicalUrl);

  const robotsContent = noindex
    ? "noindex, nofollow"
    : "index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1";
  upsertMeta('meta[name="robots"]', "name", "robots", robotsContent);
}
