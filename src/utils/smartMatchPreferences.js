/**
 * Smart Match Preferences & Intent Mapping
 * Pure ES module shared by UI, smartMatch service, smartMatchRanker, and Node.js unit tests.
 */

export const STACK_CATALOG = [
  { id: "TypeScript", label: "TypeScript", githubLang: "TypeScript" },
  { id: "JavaScript", label: "JavaScript", githubLang: "JavaScript" },
  { id: "React", label: "React", githubLang: "TypeScript" },
  { id: "Next.js", label: "Next.js", githubLang: "TypeScript" },
  { id: "Tailwind CSS", label: "Tailwind CSS", githubLang: "TypeScript" },
  { id: "Node.js", label: "Node.js", githubLang: "JavaScript" },
  { id: "Python", label: "Python", githubLang: "Python" },
  { id: "FastAPI", label: "FastAPI", githubLang: "Python" },
  { id: "Django", label: "Django", githubLang: "Python" },
  { id: "Go", label: "Go", githubLang: "Go" },
  { id: "Rust", label: "Rust", githubLang: "Rust" },
  { id: "Vue", label: "Vue", githubLang: "TypeScript" },
  { id: "Svelte", label: "Svelte", githubLang: "TypeScript" },
  { id: "Angular", label: "Angular", githubLang: "TypeScript" },
  { id: "Java", label: "Java", githubLang: "Java" },
  { id: "Spring Boot", label: "Spring Boot", githubLang: "Java" },
  { id: "C++", label: "C++", githubLang: "C++" },
  { id: "C#", label: "C#", githubLang: "C#" },
  { id: "Ruby", label: "Ruby", githubLang: "Ruby" },
  { id: "Rails", label: "Rails", githubLang: "Ruby" },
  { id: "PHP", label: "PHP", githubLang: "PHP" },
  { id: "Laravel", label: "Laravel", githubLang: "PHP" },
  { id: "Swift", label: "Swift", githubLang: "Swift" },
  { id: "Kotlin", label: "Kotlin", githubLang: "Kotlin" },
  { id: "Dart", label: "Dart", githubLang: "Dart" },
  { id: "Flutter", label: "Flutter", githubLang: "Dart" },
  { id: "PostgreSQL", label: "PostgreSQL", githubLang: "SQL" },
  { id: "GraphQL", label: "GraphQL", githubLang: "TypeScript" },
  { id: "Docker", label: "Docker", githubLang: "Shell" },
  { id: "Kubernetes", label: "Kubernetes", githubLang: "Go" },
  { id: "HTML", label: "HTML", githubLang: "HTML" },
  { id: "CSS", label: "CSS", githubLang: "CSS" },
];

const STACK_ALIAS_TO_CANONICAL = new Map([
  ["ts", "TypeScript"],
  ["typescript", "TypeScript"],
  ["js", "JavaScript"],
  ["javascript", "JavaScript"],
  ["react", "React"],
  ["reactjs", "React"],
  ["react.js", "React"],
  ["next", "Next.js"],
  ["nextjs", "Next.js"],
  ["next.js", "Next.js"],
  ["tailwind", "Tailwind CSS"],
  ["tailwindcss", "Tailwind CSS"],
  ["tailwind css", "Tailwind CSS"],
  ["node", "Node.js"],
  ["nodejs", "Node.js"],
  ["node.js", "Node.js"],
  ["py", "Python"],
  ["python", "Python"],
  ["fastapi", "FastAPI"],
  ["django", "Django"],
  ["go", "Go"],
  ["golang", "Go"],
  ["rust", "Rust"],
  ["vue", "Vue"],
  ["vuejs", "Vue"],
  ["svelte", "Svelte"],
  ["sveltekit", "Svelte"],
  ["angular", "Angular"],
  ["java", "Java"],
  ["spring", "Spring Boot"],
  ["spring boot", "Spring Boot"],
  ["cpp", "C++"],
  ["c++", "C++"],
  ["csharp", "C#"],
  ["c#", "C#"],
  ["ruby", "Ruby"],
  ["rails", "Rails"],
  ["php", "PHP"],
  ["laravel", "Laravel"],
  ["swift", "Swift"],
  ["kotlin", "Kotlin"],
  ["dart", "Dart"],
  ["flutter", "Flutter"],
  ["postgres", "PostgreSQL"],
  ["postgresql", "PostgreSQL"],
  ["graphql", "GraphQL"],
  ["docker", "Docker"],
  ["kubernetes", "Kubernetes"],
  ["k8s", "Kubernetes"],
  ["html", "HTML"],
  ["css", "CSS"],
]);

const CATALOG_BY_ID = new Map(STACK_CATALOG.map((item) => [item.id.toLowerCase(), item]));

export const WORK_TYPE_OPTIONS = [
  {
    id: "bug_fixes",
    label: "Bug fixes",
    shortLabel: "Bug fixes",
    searchLabels: ["bug", "good first issue"],
    taskTypes: ["Bug fix"],
    keywords: ["bug", "fix", "crash", "error", "broken", "regression", "fails"],
  },
  {
    id: "ui_frontend",
    label: "UI / frontend",
    shortLabel: "UI / frontend",
    searchLabels: ["frontend", "ui", "good first issue"],
    taskTypes: ["Feature", "Bug fix"],
    keywords: ["ui", "ux", "css", "layout", "responsive", "button", "modal", "component", "frontend", "tailwind", "style", "dark mode", "accessibility"],
  },
  {
    id: "documentation",
    label: "Documentation",
    shortLabel: "Docs",
    searchLabels: ["documentation", "docs", "good first issue"],
    taskTypes: ["Docs"],
    keywords: ["doc", "docs", "readme", "guide", "typo", "example", "tutorial", "documentation"],
  },
  {
    id: "tests",
    label: "Tests",
    shortLabel: "Tests",
    searchLabels: ["testing", "tests", "good first issue"],
    taskTypes: ["Tests"],
    keywords: ["test", "tests", "testing", "unit test", "e2e", "coverage", "jest", "vitest", "pytest"],
  },
  {
    id: "small_features",
    label: "Small features",
    shortLabel: "Small features",
    searchLabels: ["enhancement", "good first issue", "help wanted"],
    taskTypes: ["Feature"],
    keywords: ["feature", "enhancement", "support", "add ", "implement", "allow"],
  },
];

const WORK_TYPE_BY_ID = new Map(WORK_TYPE_OPTIONS.map((w) => [w.id, w]));

export const TIME_BUDGET_OPTIONS = [
  {
    id: "quick",
    label: "Quick win",
    sublabel: "Under 2 hours",
    shortLabel: "Quick wins",
  },
  {
    id: "weekend",
    label: "A weekend",
    sublabel: "Half-day to 2 days",
    shortLabel: "Weekend",
  },
  {
    id: "deep",
    label: "Something deeper",
    sublabel: "Multi-day feature or refactor",
    shortLabel: "Deeper work",
  },
];

const VALID_TIME_BUDGETS = new Set(TIME_BUDGET_OPTIONS.map((t) => t.id));

export const DEFAULT_WORK_TYPES = ["bug_fixes", "small_features"];
export const DEFAULT_TIME_BUDGET = "quick";
export const MAX_STACK_ITEMS = 3;

export function canonicalizeStackItem(raw) {
  const cleaned = String(raw || "").trim();
  if (!cleaned) return null;
  const key = cleaned.toLowerCase();
  if (STACK_ALIAS_TO_CANONICAL.has(key)) {
    return STACK_ALIAS_TO_CANONICAL.get(key);
  }
  const direct = CATALOG_BY_ID.get(key);
  return direct ? direct.id : null;
}

/**
 * Derives 1-3 pre-selected stack chips from a developer's GitHub profile + declared tech_stack.
 */
export function deriveDefaultStack(userProfile = {}) {
  const picked = [];
  const seen = new Set();

  const addCandidate = (raw) => {
    if (picked.length >= MAX_STACK_ITEMS) return;
    const canonical = canonicalizeStackItem(raw);
    if (!canonical || seen.has(canonical)) return;
    seen.add(canonical);
    picked.push(canonical);
  };

  for (const tech of userProfile?.techStack || []) addCandidate(tech);
  for (const fw of userProfile?.detectedFrameworks || []) addCandidate(fw);
  for (const entry of userProfile?.topLanguages || []) {
    const lang = typeof entry === "string" ? entry : entry?.language;
    addCandidate(lang);
  }

  if (picked.length === 0) {
    return ["JavaScript", "TypeScript"];
  }
  return picked;
}

/**
 * Validates and normalizes saved or draft Smart Match preferences.
 * Returns null if raw is missing/invalid.
 */
export function normalizeSmartMatchPreferences(raw) {
  if (!raw || typeof raw !== "object") return null;

  const stack = Array.from(
    new Set(
      (Array.isArray(raw.stack) ? raw.stack : [])
        .map(canonicalizeStackItem)
        .filter(Boolean)
    )
  ).slice(0, MAX_STACK_ITEMS);

  if (stack.length === 0) return null;

  const workTypes = Array.from(
    new Set(
      (Array.isArray(raw.workTypes) ? raw.workTypes : [])
        .filter((id) => WORK_TYPE_BY_ID.has(id))
    )
  );

  const timeBudget = VALID_TIME_BUDGETS.has(raw.timeBudget)
    ? raw.timeBudget
    : DEFAULT_TIME_BUDGET;

  return {
    stack,
    workTypes: workTypes.length > 0 ? workTypes : DEFAULT_WORK_TYPES,
    timeBudget,
    fastMergeOnly: Boolean(raw.fastMergeOnly),
    updatedAt: raw.updatedAt || new Date().toISOString(),
  };
}

/**
 * Translates user work-type goals into GitHub search labels behind the scenes.
 */
export function mapPreferencesToSearchLabels(preferences) {
  const workTypes = preferences?.workTypes || [];
  const labelSet = new Set();

  for (const wtId of workTypes) {
    const opt = WORK_TYPE_BY_ID.get(wtId);
    if (!opt) continue;
    for (const label of opt.searchLabels) {
      labelSet.add(label);
    }
  }

  if (labelSet.size === 0) {
    return ["good first issue", "help wanted"];
  }

  // Keep concise (max 4 labels) so GitHub search stays fast and focused
  return Array.from(labelSet).slice(0, 4);
}

/**
 * Maps confirmed stack items (including frameworks like React/FastAPI/Tailwind)
 * to valid GitHub `language:` qualifiers, falling back to detected topLanguages.
 */
export function mapStackToGitHubLanguages(stack = [], fallbackTopLanguages = []) {
  const langs = [];
  const seen = new Set();

  const pushLang = (lang) => {
    const clean = String(lang || "").trim();
    if (!clean) return;
    const key = clean.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    langs.push({ language: clean, repoCount: 1 });
  };

  for (const item of stack || []) {
    const entry = CATALOG_BY_ID.get(String(item || "").toLowerCase());
    if (entry?.githubLang) {
      pushLang(entry.githubLang);
    }
  }

  if (langs.length === 0) {
    for (const entry of fallbackTopLanguages || []) {
      const lang = typeof entry === "string" ? entry : entry?.language;
      pushLang(lang);
    }
  }

  return langs.slice(0, 3);
}

/**
 * Produces a stable cache key string for TanStack Query based on preferences.
 */
export function buildPreferencesCacheKey(preferences) {
  if (!preferences) return "default";
  const stackKey = [...(preferences.stack || [])].sort().join(",");
  const workKey = [...(preferences.workTypes || [])].sort().join(",");
  const timeKey = preferences.timeBudget || DEFAULT_TIME_BUDGET;
  const fastKey = preferences.fastMergeOnly ? "fast" : "any";
  return `${stackKey}|${workKey}|${timeKey}|${fastKey}`;
}

/**
 * Formats a concise human-readable summary for the top summary bar.
 */
export function formatPreferencesSummary(preferences) {
  if (!preferences) return "";
  const parts = [];
  if (preferences.stack?.length) {
    parts.push(preferences.stack.join(", "));
  }
  if (preferences.workTypes?.length) {
    const labels = preferences.workTypes
      .map((id) => WORK_TYPE_BY_ID.get(id)?.shortLabel)
      .filter(Boolean);
    if (labels.length > 0) parts.push(labels.join(" & "));
  }
  const timeOpt = TIME_BUDGET_OPTIONS.find((t) => t.id === preferences.timeBudget);
  if (timeOpt) parts.push(timeOpt.shortLabel);
  if (preferences.fastMergeOnly) parts.push("Fast-merge");
  return parts.join(" · ");
}

export function getWorkTypeMeta(workTypeId) {
  return WORK_TYPE_BY_ID.get(workTypeId) || null;
}
