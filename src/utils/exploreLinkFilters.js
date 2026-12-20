import { LANGUAGES } from "../../scripts/seo/languages.mjs";

// Older directory links used ?q=language:python. Treat the qualifier as a
// filter and keep the remaining text editable in the search field.
export function exploreLinkFilters(params, repo, defaults, cached) {
  const query = (params.get("q") || "").trim();
  const qualifier = query.match(/(?:^|\s)language:([^\s]+)/i);
  const requested = (params.get("language") || qualifier?.[1] || "").trim().toLowerCase();
  const language = LANGUAGES.find(lang => lang.gh === requested)?.gh;
  const keywords = language && qualifier ? query.replace(qualifier[0], "").trim() : query;

  if (repo) {
    return {
      ...defaults, labels: [], language: language || "",
      keywords: [`repo:${repo}`, keywords].filter(Boolean).join(" "),
    };
  }
  if (language) return { ...defaults, language, keywords };
  if (!query) return null;
  return { ...cached, language: qualifier ? "" : cached.language, keywords };
}
