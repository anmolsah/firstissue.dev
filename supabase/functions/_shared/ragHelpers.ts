/**
 * Pure, runtime-agnostic helpers for FirstMate's hybrid RAG pipeline.
 * Used by `supabase/functions/kb-query/index.ts` and tested directly with Node's test runner.
 */

export interface HybridChunk {
  id?: string;
  source?: string;
  title?: string;
  path?: string;
  content?: string;
  similarity?: number;
  fts_rank?: number;
  hybrid_score?: number;
}

export interface CitationSource {
  source: string;
  title: string;
  path: string;
  similarity: number;
  fts_rank?: number;
}

export interface LearnedSolutionItem {
  id?: string;
  query_text?: string;
  assistant_response?: string;
  user_correction?: string | null;
  helpful_count?: number;
  is_verified?: boolean;
  similarity?: number;
  fts_rank?: number;
  score?: number;
}

export interface StartupOrgMatch {
  id: string | number;
  github_name: string;
  display_name: string;
  description: string;
  github_url: string;
  website: string;
  category: string;
  stars: number | null;
  country: string | null;
  founded_year: number | null;
}

export interface StartupSearchParams {
  preferredCategories: string[];
  expandedKeywords: string[];
  countryFilter: string[];
  wantsNew: boolean;
  rawTokens: string[];
}

export const STARTUP_INTENT_REGEX =
  /\b(startup|startups|startup org|startup orgs|new org|new orgs|early[- ]stage|yc\b|y combinator|fast[- ]growing|emerging org|suggest.*startup|recommend.*startup|contribute.*startup|companies to contribute|tech stack.*contribute|contribute.*tech stack)\b/i;

export const STARTUP_FOLLOWUP_REGEX =
  /\b(more startups|other startups|newer ones|any in (rust|python|go|typescript|javascript|ai|fintech|security|cloud|data|india|us|uk|europe))\b/i;

export const TECH_CATEGORY_HINTS: Array<{
  pattern: RegExp;
  categories: string[];
  keywords: string[];
}> = [
  {
    pattern: /\b(ai|ml|llm|agent|agents|mcp|rag|langchain|openai|pytorch|genai|nlp|embedding|inference|vision)\b/i,
    categories: ["AI/ML"],
    keywords: ["ai", "llm", "agent", "mcp", "model", "inference", "embedding", "vector", "rag", "python"],
  },
  {
    pattern: /\b(typescript|javascript|react|next\.?js|node\.?js|frontend|vue|svelte|tailwind|web|email|sdk|cli|editor|linter|devtools)\b/i,
    categories: ["DevTools", "AI/ML", "Infrastructure"],
    keywords: ["typescript", "react", "web", "editor", "cli", "sdk", "email", "linter", "formatter", "developer", "framework"],
  },
  {
    pattern: /\b(python|fastapi|django|pydantic|ruff|uv|data science)\b/i,
    categories: ["AI/ML", "DevTools", "Data"],
    keywords: ["python", "pydantic", "ruff", "uv", "agent", "llm", "data", "ai"],
  },
  {
    pattern: /\b(rust|cargo|systems|compiler|wasm)\b/i,
    categories: ["DevTools", "Data", "Infrastructure", "FinTech"],
    keywords: ["rust", "vector", "editor", "linter", "payment", "fast", "binary", "engine"],
  },
  {
    pattern: /\b(go|golang|docker|kubernetes|k8s|ci\/cd|devops|queue|workflow|infra|infrastructure|distributed|backend)\b/i,
    categories: ["Infrastructure", "Cloud"],
    keywords: ["go", "workflow", "queue", "container", "ci/cd", "backend", "distributed", "cloud", "infrastructure"],
  },
  {
    pattern: /\b(postgres|postgresql|sql|sqlite|database|db|vector|analytics|warehouse|etl|duckdb|data)\b/i,
    categories: ["Data"],
    keywords: ["postgres", "sql", "sqlite", "database", "vector", "embedding", "storage", "analytics"],
  },
  {
    pattern: /\b(security|auth|oauth|secret|secrets|kms|iam|cybersecurity|infosec|zero[- ]trust)\b/i,
    categories: ["Security"],
    keywords: ["security", "secret", "auth", "authorization", "kms", "pki", "access"],
  },
  {
    pattern: /\b(cloud|serverless|edge|redis|self[- ]hosted|hosting|paas|deploy)\b/i,
    categories: ["Cloud", "Infrastructure"],
    keywords: ["cloud", "serverless", "edge", "redis", "self-host", "deploy", "hosting"],
  },
  {
    pattern: /\b(fintech|payment|payments|commerce|ecommerce|ledger|billing|stripe|banking)\b/i,
    categories: ["FinTech"],
    keywords: ["payment", "ledger", "commerce", "financial", "fintech", "billing"],
  },
];

const STARTUP_STOP_WORDS = new Set([
  "the", "and", "for", "with", "that", "this", "have", "having", "want", "contribute",
  "contributing", "startup", "startups", "org", "orgs", "suggest", "recommend", "few",
  "some", "good", "best", "new", "ones", "can", "you", "please", "find", "show", "tech",
  "stack", "stacks", "open", "source", "opensource", "projects", "repos", "using", "use",
]);

const EUROPE_COUNTRIES = [
  "uk",
  "germany",
  "france",
  "sweden",
  "denmark",
  "netherlands",
  "switzerland",
  "hungary",
  "spain",
  "italy",
  "poland",
  "ireland",
  "finland",
  "norway",
  "austria",
  "belgium",
  "portugal",
  "europe",
];

export function isStartupDiscoveryQuery(
  message: string,
  history: Array<{ role?: string; content?: string }> = []
): boolean {
  if (STARTUP_INTENT_REGEX.test(message)) return true;
  if (STARTUP_FOLLOWUP_REGEX.test(message)) return true;
  const recentHistory = Array.isArray(history) ? history.slice(-3) : [];
  const hadStartupContext = recentHistory.some((h) =>
    STARTUP_INTENT_REGEX.test(String(h?.content || ""))
  );
  if (
    hadStartupContext &&
    /\b(more|another|other|suggest|recommend|filter|rust|python|typescript|go|ai|fintech|security|cloud|data|new)\b/i.test(
      message
    )
  ) {
    return true;
  }
  return false;
}

/**
 * Extracts structured filters and expanded keywords for the Postgres
 * `search_startup_orgs` RPC (and for the JS fallback if RPC is unavailable).
 */
export function extractStartupSearchParams(message: string): StartupSearchParams {
  const lowerMsg = String(message || "").toLowerCase();
  const wantsNew =
    /\b(new|newest|recent|recently|emerging|latest|fresh|early|2023|2024|2025|2026)\b/i.test(
      lowerMsg
    );

  const preferredCategories = new Set<string>();
  const expandedKeywords = new Set<string>();

  for (const hint of TECH_CATEGORY_HINTS) {
    if (hint.pattern.test(lowerMsg)) {
      for (const cat of hint.categories) preferredCategories.add(cat);
      for (const kw of hint.keywords) expandedKeywords.add(kw);
    }
  }

  const rawTokens = lowerMsg
    .replace(/[^a-z0-9.+#/-]+/g, " ")
    .split(/\s+/)
    .filter((t) => t.length >= 2 && !STARTUP_STOP_WORDS.has(t));

  for (const tok of rawTokens) {
    expandedKeywords.add(tok);
  }

  const countryMatch =
    lowerMsg.match(
      /\b(india|us|usa|uk|germany|france|canada|europe|sweden|denmark|global)\b/i
    )?.[1]?.toLowerCase() || "";

  let countryFilter: string[] = [];
  if (countryMatch === "usa" || countryMatch === "us") {
    countryFilter = ["us", "usa"];
  } else if (countryMatch === "europe") {
    countryFilter = EUROPE_COUNTRIES;
  } else if (countryMatch) {
    countryFilter = [countryMatch];
  }

  return {
    preferredCategories: Array.from(preferredCategories),
    expandedKeywords: Array.from(expandedKeywords),
    countryFilter,
    wantsNew,
    rawTokens,
  };
}

/**
 * Accepts chunks that pass either the semantic similarity threshold OR a strong
 * full-text keyword match (so exact git flags like `--force-with-lease`, `git reflog`,
 * or license names aren't dropped if vector similarity is slightly below 0.30).
 * Diversifies to at most `maxPerSource` chunks per source, capped at `maxTotal`.
 */
export function selectDiversifiedChunks(
  chunks: HybridChunk[] | null | undefined,
  options: {
    minSimilarity?: number;
    minFtsOnlyRank?: number;
    minHybridFtsRank?: number;
    minHybridSimilarity?: number;
    maxPerSource?: number;
    maxTotal?: number;
  } = {}
): HybridChunk[] {
  const {
    minSimilarity = 0.30,
    minFtsOnlyRank = 0.08,
    minHybridFtsRank = 0.03,
    minHybridSimilarity = 0.22,
    maxPerSource = 2,
    maxTotal = 6,
  } = options;

  const sourceChunkCounts: Record<string, number> = {};

  return (chunks || [])
    .filter((c) => {
      const sim = typeof c.similarity === "number" ? c.similarity : 0;
      const fts = typeof c.fts_rank === "number" ? c.fts_rank : 0;
      return (
        sim > minSimilarity ||
        fts >= minFtsOnlyRank ||
        (fts >= minHybridFtsRank && sim >= minHybridSimilarity)
      );
    })
    .filter((c) => {
      const key = c.source || c.path || "unknown";
      sourceChunkCounts[key] = (sourceChunkCounts[key] || 0) + 1;
      return sourceChunkCounts[key] <= maxPerSource;
    })
    .slice(0, maxTotal);
}

/**
 * Extracts deduplicated citation metadata for the frontend from diversified chunks.
 */
export function extractCitationSources(
  diversifiedChunks: HybridChunk[],
  options: { minSimilarity?: number; minFtsRank?: number } = {}
): CitationSource[] {
  const { minSimilarity = 0.32, minFtsRank = 0.08 } = options;
  const sources: CitationSource[] = [];
  const seenPaths = new Set<string>();

  for (const chunk of diversifiedChunks) {
    const sim = typeof chunk.similarity === "number" ? chunk.similarity : 0;
    const fts = typeof chunk.fts_rank === "number" ? chunk.fts_rank : 0;
    if ((sim > minSimilarity || fts >= minFtsRank) && chunk.path && !seenPaths.has(chunk.path)) {
      seenPaths.add(chunk.path);
      sources.push({
        source: chunk.source || "",
        title: chunk.title || "",
        path: chunk.path,
        similarity: sim,
        ...(typeof chunk.fts_rank === "number" ? { fts_rank: chunk.fts_rank } : {}),
      });
    }
  }

  return sources;
}

/**
 * Merges and deduplicates client-provided local learned context and DB-retrieved
 * semantic/FTS learned solutions, keeping up to `maxItems` distinct high-signal entries.
 */
export function mergeLearnedSolutions(
  clientLearned: LearnedSolutionItem[] | null | undefined,
  dbLearned: LearnedSolutionItem[] | null | undefined,
  maxItems = 3
): LearnedSolutionItem[] {
  const combined = [
    ...(Array.isArray(dbLearned) ? dbLearned : []),
    ...(Array.isArray(clientLearned) ? clientLearned : []),
  ];

  const deduped: LearnedSolutionItem[] = [];
  const seenKeys = new Set<string>();

  for (const item of combined) {
    if (!item) continue;
    const q = String(item.query_text || "").trim().toLowerCase().replace(/\s+/g, " ");
    const ans = String(item.user_correction || item.assistant_response || "")
      .trim()
      .toLowerCase()
      .replace(/\s+/g, " ");
    if (!q && !ans) continue;

    const key = `${q}::${ans.slice(0, 120)}`;
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);

    deduped.push(item);
    if (deduped.length >= maxItems) break;
  }

  return deduped;
}

/**
 * Keyword-based fallback filter for `ai_learned_solutions` if the Postgres
 * `match_learned_solutions` RPC is not yet deployed. Avoids polluting prompts
 * with unrelated global rows.
 */
export function filterLearnedSolutionsByKeywords(
  message: string,
  candidates: LearnedSolutionItem[],
  maxItems = 3
): LearnedSolutionItem[] {
  const terms = String(message || "")
    .toLowerCase()
    .replace(/[^a-z0-9._/#+-]+/g, " ")
    .split(/\s+/)
    .filter((t) => t.length >= 3 && !STARTUP_STOP_WORDS.has(t));

  if (terms.length === 0 || !Array.isArray(candidates) || candidates.length === 0) {
    return [];
  }

  return candidates
    .map((item) => {
      const hay = `${item.query_text || ""} ${item.user_correction || ""} ${item.assistant_response || ""}`.toLowerCase();
      let hits = 0;
      for (const t of terms) {
        if (hay.includes(t)) hits++;
      }
      return { item, hits };
    })
    .filter((entry) => entry.hits > 0)
    .sort(
      (a, b) =>
        b.hits - a.hits ||
        (Number(b.item.helpful_count) || 0) - (Number(a.item.helpful_count) || 0)
    )
    .slice(0, maxItems)
    .map((entry) => entry.item);
}

/**
 * Formats a learned solution row into compact text suitable for OpenRouter embeddings.
 */
export function buildLearnedSolutionEmbeddingText(row: {
  query_text?: string;
  user_correction?: string | null;
  assistant_response?: string;
}): string {
  const parts: string[] = [];
  if (row.query_text) parts.push(`Question: ${String(row.query_text).trim()}`);
  if (row.user_correction && String(row.user_correction).trim()) {
    parts.push(`Correction: ${String(row.user_correction).trim()}`);
  } else if (row.assistant_response) {
    parts.push(`Answer: ${String(row.assistant_response).trim().slice(0, 800)}`);
  }
  return parts.join("\n").slice(0, 1600);
}

/**
 * Formats a startup_orgs row into compact text suitable for OpenRouter embeddings.
 */
export function buildStartupOrgEmbeddingText(org: {
  display_name?: string;
  github_name?: string;
  category?: string;
  country?: string | null;
  founded_year?: number | null;
  description?: string;
}): string {
  const parts = [
    `${org.display_name || org.github_name || ""} (@${org.github_name || ""})`,
    org.category ? `Category: ${org.category}` : "",
    org.country ? `Country: ${org.country}` : "",
    org.founded_year ? `Founded: ${org.founded_year}` : "",
    org.description ? `Description: ${org.description}` : "",
  ].filter(Boolean);
  return parts.join(" | ").slice(0, 1200);
}

// ---------------------------------------------------------------------------
// Issue Discovery Intent, Tech Stack Extraction & Ranking Helpers
// ---------------------------------------------------------------------------

export type IssueSourceFilter = "all" | "community" | "startup" | "trusted" | "trending";

export interface IssueDiscoveryIntent {
  isIssueDiscovery: boolean;
  needsTechStack: boolean;
  languages: string[];
  skills: string[];
  sourceFilter: IssueSourceFilter;
  beginnerOnly: boolean;
  topicKeywords: string[];
  anyLanguage: boolean;
}

export interface MatchedIssueCard {
  id: string;
  repo_full_name: string;
  issue_number: number | null;
  issue_url: string;
  title: string;
  language: string | null;
  labels: string[];
  comments_count: number;
  repo_stars: number;
  source_type: "community" | "startup" | "trusted" | "trending" | "github";
  updated_at: string | null;
  body_snippet?: string;
}

const ISSUE_DISCOVERY_EXCLUDE_REGEX =
  /\b(what is (a |the )?(good first issue|help wanted)|how (do i|to) (fix|solve|approach|tackle|resolve|close|claim|comment on) (this |the |my |an? )?issue|how to (write|create|label) (a )?(good first )?issue)\b/i;

export const ISSUE_DISCOVERY_REGEX =
  /\b((find|show|suggest|recommend|give|get|list|fetch|search|look(?:ing)? for)\b.{0,45}\b(issues?|good first issues?|beginner[- ]friendly|first[- ]timers?|tasks? to contribute|repos? to contribute)|(good first issues?|beginner[- ]friendly issues?|beginner issues?|first[- ]timer issues?|easy issues?|starter issues?|community issues?|trending issues?|open[- ]source issues?)\b|issues?\s+(to work on|to contribute|for beginners?|in\s+[a-z0-9+#.-]+|from\s+(community|startup|startups|trusted|trending))|where (can|should) i (contribute|start contributing))\b/i;

const START_JOURNEY = /\b(?:(?:begin(?:ning)?|start(?:ing)?) (?:my |the |an? )?(?:open[- ]?source |oss |contribution )?journey|(?:want to |how (?:do|can) i |help me )?(?:start|get started)(?: with| in| on)? (?:open[- ]?source|oss|contributing)|(?:new to|beginner in|first time (?:in|with)) (?:open[- ]?source|oss)|(?:make|submit|open) my first (?:pr|pull request|contribution)|(?:want|like) to contribute|(?:how|where) (?:do|can|should) i (?:contribute|begin contributing)|(?:my )?first (?:open[- ]?source|oss) contribution|easy (?:tasks?|tickets?)|(?:beginner|starter) tasks?|(?:open|unassigned|available|simple|small|trusted|startup) issues?)\b|^(?:issues?|how do i start|where do i start)[.!? ]*$/i;
const ASSISTANT_ASKED_STACK_REGEX =
  /\b(which|what)\s+(tech stack|programming language|languages?|stack|skills?|frameworks?)\b/i;

const ANY_LANGUAGE_REGEX =
  /\b(any language|any stack|any tech|anything|all languages|no preference|doesn'?t matter|surprise me|whatever)\b/i;

const TECH_STACK_RULES: Array<{
  pattern: RegExp;
  languages: string[];
  skills: string[];
}> = [
  { pattern: /\b(typescript|ts)\b/i, languages: ["TypeScript"], skills: ["typescript"] },
  { pattern: /\b(javascript|js|node\.?js|nodejs|express)\b/i, languages: ["JavaScript"], skills: ["javascript", "node"] },
  { pattern: /\b(react|reactjs|react\.js)\b/i, languages: ["TypeScript", "JavaScript"], skills: ["react"] },
  { pattern: /\b(next\.?js|nextjs)\b/i, languages: ["TypeScript", "JavaScript"], skills: ["nextjs", "react"] },
  { pattern: /\b(vue|vuejs|vue\.js|nuxt)\b/i, languages: ["TypeScript", "JavaScript"], skills: ["vue"] },
  { pattern: /\b(svelte|sveltekit)\b/i, languages: ["TypeScript", "JavaScript"], skills: ["svelte"] },
  { pattern: /\b(angular)\b/i, languages: ["TypeScript"], skills: ["angular"] },
  { pattern: /\b(tailwind|tailwindcss|css|html|frontend|front-end|ui)\b/i, languages: ["TypeScript", "JavaScript", "CSS", "HTML"], skills: ["frontend", "ui"] },
  { pattern: /\b(python|py|fastapi|django|flask|pydantic|pytest)\b/i, languages: ["Python"], skills: ["python"] },
  { pattern: /\b(ai|ml|machine learning|llm|agent|agents|pytorch|tensorflow|nlp|data science)\b/i, languages: ["Python", "TypeScript"], skills: ["ai", "ml"] },
  { pattern: /\b(rust|cargo)\b/i, languages: ["Rust"], skills: ["rust"] },
  { pattern: /\b(go|golang)\b/i, languages: ["Go"], skills: ["go"] },
  { pattern: /\b(java|spring|springboot|spring boot)\b/i, languages: ["Java"], skills: ["java"] },
  { pattern: /\b(c\+\+|cpp)(?!\w)/i, languages: ["C++"], skills: ["cpp"] },
  { pattern: /(?<!\w)(c#|csharp|dotnet|\.net)(?!\w)/i, languages: ["C#"], skills: ["csharp"] },
  { pattern: /\b(ruby|rails)\b/i, languages: ["Ruby"], skills: ["ruby"] },
  { pattern: /\b(php|laravel)\b/i, languages: ["PHP"], skills: ["php"] },
  { pattern: /\b(swift|ios)\b/i, languages: ["Swift"], skills: ["swift"] },
  { pattern: /\b(kotlin|android)\b/i, languages: ["Kotlin"], skills: ["kotlin"] },
  { pattern: /\b(dart|flutter)\b/i, languages: ["Dart"], skills: ["flutter", "dart"] },
  { pattern: /\b(elixir|phoenix)\b/i, languages: ["Elixir"], skills: ["elixir"] },
  { pattern: /\b(sql|postgres|postgresql|sqlite|database)\b/i, languages: ["SQL"], skills: ["sql", "database"] },
  { pattern: /\b(docker|kubernetes|k8s|devops|ci\/cd|shell|bash)\b/i, languages: ["Shell", "Go"], skills: ["devops", "docker"] },
];

const TOPIC_KEYWORD_RULES: Array<{ pattern: RegExp; keyword: string }> = [
  { pattern: /\b(docs?|documentation|readme|glossary|markdown|writing|translate|translation)\b/i, keyword: "docs" },
  { pattern: /\b(tests?|testing|unit test|e2e|pytest|jest|vitest)\b/i, keyword: "tests" },
  { pattern: /\b(bug|bugs|bugfix|fix)\b/i, keyword: "bug" },
  { pattern: /\b(ui|ux|design|css|styling|frontend|component)\b/i, keyword: "ui" },
  { pattern: /\b(cli|command line|terminal|devtools)\b/i, keyword: "cli" },
  { pattern: /\b(api|backend|server|rest|graphql)\b/i, keyword: "backend" },
  { pattern: /\b(security|auth|privacy|pii)\b/i, keyword: "security" },
];

export function extractTechStackFromText(text: string): {
  languages: string[];
  skills: string[];
  topicKeywords: string[];
  anyLanguage: boolean;
} {
  const input = String(text || "");
  const languages = new Set<string>();
  const skills = new Set<string>();
  const topicKeywords = new Set<string>();

  for (const rule of TECH_STACK_RULES) {
    if (rule.pattern.test(input)) {
      for (const lang of rule.languages) languages.add(lang);
      for (const skill of rule.skills) skills.add(skill);
    }
  }

  for (const rule of TOPIC_KEYWORD_RULES) {
    if (rule.pattern.test(input)) {
      topicKeywords.add(rule.keyword);
    }
  }

  const anyLanguage = ANY_LANGUAGE_REGEX.test(input);

  return {
    languages: Array.from(languages),
    skills: Array.from(skills),
    topicKeywords: Array.from(topicKeywords),
    anyLanguage,
  };
}

export function extractIssueSourceFilter(text: string): IssueSourceFilter | null {
  const input = String(text || "");
  if (/\b(community|community projects?|community repos?)\b/i.test(input)) return "community";
  if (/\b(startup|startups|startup orgs?)\b/i.test(input)) return "startup";
  if (/\b(trusted|trusted repos?|verified repos?)\b/i.test(input)) return "trusted";
  if (/\b(trending|hot|popular|latest|fresh)\b/i.test(input)) return "trending";
  if (/\b(all issues|all sections|everywhere|any source)\b/i.test(input)) return "all";
  return null;
}

/**
 * Detects whether the user is asking FirstMate to find open-source issues,
 * extracts their requested tech stack / skills / preferred source, and flags
 * whether FirstMate should ask for their tech stack first.
 */
export function detectIssueDiscoveryIntent(
  message: string,
  history: Array<{ role?: string; content?: string }> = []
): IssueDiscoveryIntent {
  const msg = String(message || "").trim();
  const empty: IssueDiscoveryIntent = {
    isIssueDiscovery: false,
    needsTechStack: false,
    languages: [],
    skills: [],
    sourceFilter: "all",
    beginnerOnly: true,
    topicKeywords: [],
    anyLanguage: false,
  };

  if (!msg || ISSUE_DISCOVERY_EXCLUDE_REGEX.test(msg) ||
      /\b(?:explain|fix|solve|understand|approach|review|claim|debug)\b.{0,35}\b(?:this issue|issue #\d+|my issue|the issue)\b/i.test(msg) ||
      (/\b(?:startups?|startup orgs?)\b/i.test(msg) && !/\b(?:issues?|tasks?|tickets?)\b/i.test(msg) && /\b(?:orgs?|companies|suggest|recommend|list|show|find|want to contribute)\b/i.test(msg))) {
    return empty;
  }

  const directMatch = ISSUE_DISCOVERY_REGEX.test(msg) || START_JOURNEY.test(msg) ||
    /\b(?:beginner|newbie|newcomer|first timer)\b.{0,50}\b(?:where to start|where do i start|help me start|how to start)\b/i.test(msg) ||
    (/^.{0,60}\bissues?\s*[.!?]*$/i.test(msg) && extractTechStackFromText(msg).languages.length > 0);
  const currentStack = extractTechStackFromText(msg);
  const currentSource = /\ball (?:sources|sections|issues)\b/i.test(msg) ? "all" : extractIssueSourceFilter(msg);

  const recentHistory = Array.isArray(history) ? history.slice(-8) : [];
  const lastAssistant = [...recentHistory].reverse().find((h) => h?.role === "assistant");

  const assistantJustAskedForStack = Boolean(
    lastAssistant && ASSISTANT_ASKED_STACK_REGEX.test(String(lastAssistant.content || ""))
  );
  const priorUserWantedIssues = recentHistory.some(
    (h) => h?.role === "user" && (ISSUE_DISCOVERY_REGEX.test(String(h?.content || "")) || START_JOURNEY.test(String(h?.content || "")))
  );

  const hasCurrentStackSignal =
    currentStack.languages.length > 0 ||
    currentStack.skills.length > 0 ||
    currentStack.topicKeywords.includes("docs") ||
    currentStack.anyLanguage;

  const isFollowupRequest =
    (assistantJustAskedForStack && (hasCurrentStackSignal || currentSource !== null)) ||
    (priorUserWantedIssues &&
      (hasCurrentStackSignal ||
        currentSource !== null ||
        /\b(more|another|other|different|show more|next)\b/i.test(msg)));

  if (!directMatch && (!isFollowupRequest || /\b(?:how (?:do|can|to)|explain|debug|what is|error|fix this|set up|install|review)\b/i.test(msg))) {
    return empty;
  }

  // A second "more" should still remember a recent stack and source.
  const priorTurns = [...recentHistory].reverse().filter(h => h?.role === "user");
  const priorStack = (!hasCurrentStackSignal && isFollowupRequest
    ? priorTurns.map(h => extractTechStackFromText(h.content || "")).find(stack =>
      stack.anyLanguage || stack.languages.length || stack.topicKeywords.includes("docs"))
    : null) || { languages: [], skills: [], topicKeywords: [], anyLanguage: false };

  const languages =
    currentStack.languages.length > 0 ? currentStack.languages : priorStack.languages;
  const skills = currentStack.skills.length > 0 ? currentStack.skills : priorStack.skills;
  const topicKeywords = Array.from(
    new Set([...currentStack.topicKeywords, ...priorStack.topicKeywords])
  );
  const anyLanguage = currentStack.anyLanguage || priorStack.anyLanguage;

  const priorSource = isFollowupRequest
    ? priorTurns.map(h => extractIssueSourceFilter(h.content || "")).find(Boolean)
    : null;
  const sourceFilter: IssueSourceFilter = currentSource || priorSource || "all";

  const beginnerOnly = !/\b(advanced|hard|complex|experienced|non[- ]beginner)\b/i.test(msg);

  const hasEnoughStackInfo =
    languages.length > 0 ||
    skills.length > 0 ||
    topicKeywords.includes("docs") ||
    anyLanguage;

  return {
    isIssueDiscovery: true,
    needsTechStack: !hasEnoughStackInfo,
    languages,
    skills,
    sourceFilter,
    beginnerOnly,
    topicKeywords,
    anyLanguage,
  };
}

const BEGINNER_LABEL_SET = new Set([
  "good first issue",
  "first-timers-only",
  "beginner",
  "beginner-friendly",
  "help wanted",
  "easy",
  "starter",
  "up-for-grabs",
]);

/**
 * Ranks, deduplicates, and diversifies candidate issues (max 2 per repo)
 * so FirstMate recommends a balanced, relevant set of verified open issues.
 */
export function scoreAndDiversifyIssues(
  candidates: MatchedIssueCard[],
  intent: Pick<IssueDiscoveryIntent, "languages" | "skills" | "topicKeywords" | "sourceFilter">,
  maxTotal = 6
): MatchedIssueCard[] {
  if (!Array.isArray(candidates) || candidates.length === 0) return [];

  const targetLangs = new Set(intent.languages.map((l) => l.toLowerCase()));
  const targetTerms = Array.from(
    new Set([...intent.skills, ...intent.topicKeywords].map((t) => t.toLowerCase()))
  );

  const seenUrls = new Set<string>();
  const scored: Array<{ item: MatchedIssueCard; score: number }> = [];

  for (const item of candidates) {
    if (!item?.issue_url || seenUrls.has(item.issue_url)) continue;
    seenUrls.add(item.issue_url);

    let score = 0;

    // Source priority
    if (intent.sourceFilter !== "all" && item.source_type === intent.sourceFilter) {
      score += 50;
    } else if (item.source_type === "community") {
      score += 35;
    } else if (item.source_type === "startup") {
      score += 22;
    } else if (item.source_type === "trusted") {
      score += 20;
    } else if (item.source_type === "trending") {
      score += 14;
    } else {
      score += 10;
    }

    // Language match (requested tech stack always takes precedence)
    const itemLang = (item.language || "").toLowerCase();
    const langMatched = Boolean(itemLang && targetLangs.has(itemLang));
    if (langMatched) {
      score += 65;
    }

    // Skill / topic keyword match in title, labels, repo name, or snippet
    const haystack = [
      item.repo_full_name,
      item.title,
      ...(item.labels || []),
      item.body_snippet || "",
    ]
      .join(" ")
      .toLowerCase();

    let termHits = 0;
    for (const term of targetTerms) {
      if (term.length >= 2 && haystack.includes(term)) {
        termHits++;
      }
    }
    score += Math.min(termHits * 15, 45);

    // Penalize unrelated language when the user asked for specific language(s)
    if (targetLangs.size > 0 && !langMatched && termHits === 0) {
      score -= 40;
    }

    // Beginner-friendly label bonus
    const hasBeginnerLabel = (item.labels || []).some((lbl) =>
      BEGINNER_LABEL_SET.has(String(lbl).toLowerCase())
    );
    if (hasBeginnerLabel) score += 15;

    // Unclaimed / low-competition bonus
    if (item.comments_count === 0) score += 10;
    else if (item.comments_count <= 2) score += 5;

    scored.push({ item, score });
  }

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    const tA = a.item.updated_at ? Date.parse(a.item.updated_at) : 0;
    const tB = b.item.updated_at ? Date.parse(b.item.updated_at) : 0;
    return tB - tA;
  });

  const repoCounts: Record<string, number> = {};
  const result: MatchedIssueCard[] = [];

  for (const entry of scored) {
    const repoKey = entry.item.repo_full_name.toLowerCase();
    const count = repoCounts[repoKey] || 0;
    if (count >= 2) continue;
    repoCounts[repoKey] = count + 1;
    result.push(entry.item);
    if (result.length >= maxTotal) break;
  }

  return result;
}
