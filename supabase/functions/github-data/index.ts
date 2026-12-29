import { monitorEdge } from "../_shared/edgeMetrics.ts";
import { storedGitHubToken } from "../_shared/githubConnection.ts";
// Supabase Edge Function: GitHub Data Proxy & Cache
// Deploy: supabase functions deploy github-data

import { serve } from "https://deno.land/std@0.177.0/http/server.ts";
import { getCorsHeaders } from "../_shared/cors.ts";
import { createAdminClient, createUserClient } from "../_shared/supabaseClient.ts";
import {
  fetchRepoHealthGraphQLBatch,
  type RepoHealthRecord,
} from "../_shared/repoHealth.ts";

import { createSearchCache, SearchLimit, GitHubReconnect, background } from "../_shared/githubSearchCache.ts";

const searchCache = createSearchCache(key => Deno.env.get(key));
const GITHUB_API_BASE = 'https://api.github.com';

// Framework detection map — maps repo topics to framework names
const FRAMEWORK_KEYWORDS: Record<string, string> = {
  'react': 'React', 'reactjs': 'React', 'react-js': 'React',
  'nextjs': 'Next.js', 'next-js': 'Next.js', 'next': 'Next.js',
  'vue': 'Vue', 'vuejs': 'Vue', 'vue-js': 'Vue',
  'nuxt': 'Nuxt', 'nuxtjs': 'Nuxt',
  'angular': 'Angular', 'angularjs': 'Angular',
  'svelte': 'Svelte', 'sveltekit': 'SvelteKit',
  'express': 'Express', 'expressjs': 'Express',
  'nestjs': 'NestJS', 'nest-js': 'NestJS',
  'fastify': 'Fastify',
  'django': 'Django', 'flask': 'Flask', 'fastapi': 'FastAPI',
  'spring': 'Spring', 'springboot': 'Spring Boot', 'spring-boot': 'Spring Boot',
  'rails': 'Rails', 'ruby-on-rails': 'Rails',
  'laravel': 'Laravel',
  'tailwindcss': 'Tailwind CSS', 'tailwind': 'Tailwind CSS',
  'bootstrap': 'Bootstrap',
  'nodejs': 'Node.js', 'node-js': 'Node.js', 'node': 'Node.js',
  'deno': 'Deno',
  'docker': 'Docker', 'kubernetes': 'Kubernetes',
  'typescript': 'TypeScript',
  'graphql': 'GraphQL',
  'mongodb': 'MongoDB', 'postgresql': 'PostgreSQL', 'postgres': 'PostgreSQL',
  'firebase': 'Firebase', 'supabase': 'Supabase',
  'flutter': 'Flutter', 'dart': 'Dart',
  'react-native': 'React Native', 'reactnative': 'React Native',
  'tensorflow': 'TensorFlow', 'pytorch': 'PyTorch',
  'aws': 'AWS', 'gcp': 'GCP', 'azure': 'Azure',
};

// Redis Helpers using Upstash REST API
async function redisGet(key: string) {
  const url = Deno.env.get("UPSTASH_REDIS_REST_URL");
  const token = Deno.env.get("UPSTASH_REDIS_REST_TOKEN");
  if (!url || !token) return null;

  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify(["GET", key])
    });
    const data = await res.json();
    if (data.result) {
      return JSON.parse(data.result);
    }
  } catch {
    console.warn("[github-data] Redis GET unavailable");
  }
  return null;
}

async function redisSet(key: string, value: any, ex: number) {
  const url = Deno.env.get("UPSTASH_REDIS_REST_URL");
  const token = Deno.env.get("UPSTASH_REDIS_REST_TOKEN");
  if (!url || !token) return;

  try {
    await fetch(url, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify(["SET", key, JSON.stringify(value), "EX", ex])
    });
  } catch {
    console.warn("[github-data] Redis SET unavailable");
  }
}

function daysSince(dateStr: string): number {
  return Math.floor((Date.now() - new Date(dateStr).getTime()) / (1000 * 60 * 60 * 24));
}

const MANIFEST_FRAMEWORK_MAP: Array<[RegExp, string]> = [
  [/^react(-dom)?$/i, 'React'],
  [/^next$/i, 'Next.js'],
  [/^vue$/i, 'Vue'],
  [/^nuxt/i, 'Nuxt'],
  [/^@angular\//i, 'Angular'],
  [/^svelte$/i, 'Svelte'],
  [/^@sveltejs\/kit$/i, 'SvelteKit'],
  [/^astro$/i, 'Astro'],
  [/^tailwindcss$/i, 'Tailwind CSS'],
  [/^vite$/i, 'Vite'],
  [/^typescript$/i, 'TypeScript'],
  [/^express$/i, 'Express'],
  [/^@nestjs\/core$/i, 'NestJS'],
  [/^fastify$/i, 'Fastify'],
  [/^prisma$/i, 'Prisma'],
  [/^@supabase\/supabase-js$/i, 'Supabase'],
  [/^@tanstack\/react-query$/i, 'React Query'],
  [/^(vitest|jest)$/i, 'Testing'],
  [/^(@playwright\/test|cypress)$/i, 'E2E Testing'],
  [/^graphql$/i, 'GraphQL'],
  [/^three$/i, 'Three.js'],
  [/^framer-motion$/i, 'Framer Motion'],
  [/^(zustand|@reduxjs\/toolkit|redux)$/i, 'State Management'],
  [/^django$/i, 'Django'],
  [/^fastapi$/i, 'FastAPI'],
  [/^flask$/i, 'Flask'],
  [/^(torch|pytorch)$/i, 'PyTorch'],
  [/^tensorflow$/i, 'TensorFlow'],
  [/^pandas$/i, 'Pandas'],
  [/^sqlalchemy$/i, 'SQLAlchemy'],
  [/^pydantic$/i, 'Pydantic'],
  [/^pytest$/i, 'Pytest'],
  [/^tokio$/i, 'Tokio'],
  [/^serde$/i, 'Serde'],
  [/^axum$/i, 'Axum'],
  [/^actix-web$/i, 'Actix Web'],
  [/^tauri$/i, 'Tauri'],
  [/^gin-gonic\/gin$/i, 'Gin'],
  [/^labstack\/echo$/i, 'Echo'],
  [/^gofiber\/fiber$/i, 'Fiber'],
  [/^spf13\/cobra$/i, 'Cobra'],
];

const TEXT_MANIFEST_KEYWORDS: Array<[string, string]> = [
  ['django', 'Django'],
  ['fastapi', 'FastAPI'],
  ['flask', 'Flask'],
  ['pytorch', 'PyTorch'],
  ['torch', 'PyTorch'],
  ['tensorflow', 'TensorFlow'],
  ['pandas', 'Pandas'],
  ['sqlalchemy', 'SQLAlchemy'],
  ['pydantic', 'Pydantic'],
  ['pytest', 'Pytest'],
  ['tokio', 'Tokio'],
  ['serde', 'Serde'],
  ['axum', 'Axum'],
  ['actix-web', 'Actix Web'],
  ['tauri', 'Tauri'],
  ['gin-gonic/gin', 'Gin'],
  ['labstack/echo', 'Echo'],
  ['gofiber/fiber', 'Fiber'],
  ['spf13/cobra', 'Cobra'],
];

function detectFrameworksFromManifestTexts(texts: {
  pkg?: string | null;
  req?: string | null;
  pyproj?: string | null;
  cargo?: string | null;
  gomod?: string | null;
}): string[] {
  const found = new Set<string>();

  if (texts.pkg) {
    try {
      const parsed = JSON.parse(texts.pkg);
      const depNames = [
        ...Object.keys(parsed?.dependencies || {}),
        ...Object.keys(parsed?.devDependencies || {}),
      ];
      for (const dep of depNames) {
        for (const [pattern, label] of MANIFEST_FRAMEWORK_MAP) {
          if (pattern.test(dep)) found.add(label);
        }
      }
    } catch {
      // Ignore malformed package.json
    }
  }

  const lineSources = [texts.req, texts.pyproj, texts.cargo, texts.gomod].filter(Boolean) as string[];
  for (const content of lineSources) {
    const lower = content.toLowerCase();
    for (const [needle, label] of TEXT_MANIFEST_KEYWORDS) {
      if (lower.includes(needle)) {
        found.add(label);
      }
    }
  }

  return Array.from(found);
}

type SearchActor = { id: string; getToken: () => Promise<string> };

// Resolve identity from the signed Supabase session. Defer the private lookup
// until a cache miss so public hits never need to read a GitHub credential.
async function searchActor(req: Request): Promise<SearchActor | null> {
  if (!req.headers.get("Authorization")) return null;
  const { data: { user }, error } = await createUserClient(req).auth.getUser();
  if (error || !user) return null;
  return {
    id: user.id,
    async getToken() {
      const token = await storedGitHubToken(createAdminClient(), user.id);
      if (!token) throw new GitHubReconnect();
      return token;
    },
  };
}

async function extractProfile(username: string, actor: SearchActor) {
  const cacheKey = `profile:v4:${actor.id}:${username}`;

  // 1. Check Cache
  const cached = await redisGet(cacheKey);
  if (cached) return cached;

  const ghToken = await actor.getToken();

  // 2. Fetch from GitHub
  const reposResponse = await fetch(
    `${GITHUB_API_BASE}/users/${username}/repos?sort=pushed&per_page=30&type=owner`,
    {
      headers: {
        Accept: 'application/vnd.github.v3+json',
        Authorization: `Bearer ${ghToken}`,
      },
    }
  );

  if (reposResponse.status === 401) throw new GitHubReconnect();
  if (!reposResponse.ok) {
    throw new Error(`GitHub API error: ${reposResponse.status}`);
  }

  const repos = (await reposResponse.json()).filter((repo: any) => !repo.private);

  // 3. Process Data
  const languageCounts: Record<string, number> = {};
  const topics = new Set<string>();
  const detectedFrameworks = new Set<string>();
  let totalStars = 0;
  let totalForks = 0;

  repos.forEach((repo: any) => {
    if (repo.language) {
      languageCounts[repo.language] = (languageCounts[repo.language] || 0) + 1;
    }
    if (repo.topics) {
      repo.topics.forEach((t: string) => {
        topics.add(t);
        const normalized = t.toLowerCase().replace(/\s+/g, '');
        if (FRAMEWORK_KEYWORDS[normalized]) {
          detectedFrameworks.add(FRAMEWORK_KEYWORDS[normalized]);
        }
      });
    }
    totalStars += repo.stargazers_count || 0;
    totalForks += repo.forks_count || 0;
  });

  // 4. Batched GraphQL: inspect manifests on top 6 non-fork repos + real PR contribution history
  let externalPRCount = 0;
  let totalPRCount = 0;
  const recentContributedRepos: string[] = [];

  if (ghToken) {
    const ownedTopRepos = (Array.isArray(repos) ? repos : [])
      .filter((r: any) => !r.fork && !r.archived && /^[a-zA-Z0-9._-]+$/.test(r.name || ''))
      .slice(0, 6);

    const repoFields = ownedTopRepos
      .map((r: any, idx: number) => `
        r${idx}: repository(owner: "${username}", name: "${r.name}") {
          pkg: object(expression: "HEAD:package.json") { ... on Blob { text } }
          req: object(expression: "HEAD:requirements.txt") { ... on Blob { text } }
          pyproj: object(expression: "HEAD:pyproject.toml") { ... on Blob { text } }
          cargo: object(expression: "HEAD:Cargo.toml") { ... on Blob { text } }
          gomod: object(expression: "HEAD:go.mod") { ... on Blob { text } }
        }`)
      .join('\n');

    const gqlQuery = `query($login:String!) {
      user(login:$login) {
        contributionsCollection {
          totalPullRequestContributions
          totalCommitContributions
          pullRequestContributionsByRepository(maxRepositories: 15) {
            repository { nameWithOwner stargazerCount isPrivate }
            contributions { totalCount }
          }
        }
      }
      ${repoFields}
    }`;

    try {
      const gqlRes = await fetch(`${GITHUB_API_BASE}/graphql`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${ghToken}`,
          'Content-Type': 'application/json',
          'User-Agent': 'firstissue.dev',
        },
        body: JSON.stringify({ query: gqlQuery, variables: { login: username } }),
      });

      if (gqlRes.ok) {
        const gqlData = (await gqlRes.json())?.data || {};
        const contrib = gqlData.user?.contributionsCollection;
        if (contrib) {
          totalPRCount = Number(contrib.totalPullRequestContributions ?? 0);
          const prByRepo: any[] = contrib.pullRequestContributionsByRepository || [];
          const lowerUser = `${username.toLowerCase()}/`;
          for (const entry of prByRepo) {
            if (entry.repository?.isPrivate) continue;
            const nameWithOwner: string = entry?.repository?.nameWithOwner || '';
            const count = Number(entry?.contributions?.totalCount ?? 0);
            if (nameWithOwner && !nameWithOwner.toLowerCase().startsWith(lowerUser)) {
              externalPRCount += count;
              if (recentContributedRepos.length < 5) {
                recentContributedRepos.push(nameWithOwner);
              }
            }
          }
        }

        ownedTopRepos.forEach((_: any, idx: number) => {
          const node = gqlData[`r${idx}`];
          if (!node) return;
          const manifestFrameworks = detectFrameworksFromManifestTexts({
            pkg: node.pkg?.text,
            req: node.req?.text,
            pyproj: node.pyproj?.text,
            cargo: node.cargo?.text,
            gomod: node.gomod?.text,
          });
          manifestFrameworks.forEach((fw) => detectedFrameworks.add(fw));
        });
      }
    } catch {
      console.warn("[github-data] Optional profile details unavailable");
    }
  }

  const topLanguages = Object.entries(languageCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([lang, count]) => ({ language: lang, repoCount: count }));

  let experienceLevel = 'beginner';
  if (externalPRCount >= 1 || totalPRCount >= 3 || repos.length > 15 || totalStars > 40) {
    experienceLevel = 'intermediate';
  }
  if (externalPRCount >= 5 || totalPRCount >= 15 || (repos.length > 40 && totalStars > 180)) {
    experienceLevel = 'advanced';
  }

  const profile = {
    username,
    topLanguages,
    topics: Array.from(topics).slice(0, 15),
    detectedFrameworks: Array.from(detectedFrameworks).slice(0, 20),
    repoCount: repos.length,
    totalStars,
    totalForks,
    experienceLevel,
    externalPRCount,
    totalPRCount,
    recentContributedRepos,
  };

  // 5. Cache (TTL: 24 hours = 86400s)
  await redisSet(cacheKey, profile, 86400);

  return profile;
}

function stripTemplateNoise(rawBody: string | null | undefined, maxLen = 450): string {
  if (!rawBody || typeof rawBody !== 'string') return '';
  return rawBody
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/^#+\s*(describe the bug|bug description|steps to reproduce|expected behavior|additional context|checklist)\b.*$/gim, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .substring(0, maxLen);
}

function getSafeAdminClient() {
  try {
    if (Deno.env.get("SUPABASE_URL") && Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")) {
      return createAdminClient();
    }
  } catch {
    // Graceful no-op when service credentials aren't mounted
  }
  return null;
}

async function fetchTrustedRepoSlugsForLanguages(langList: string[]): Promise<string[]> {
  const admin = getSafeAdminClient();
  if (!admin || langList.length === 0) return [];

  try {
    const { data } = await admin
      .from("trusted_repos")
      .select("github_url, organization, name, language")
      .eq("is_active", true)
      .order("stars", { ascending: false })
      .limit(60);

    const langSet = new Set(langList.map((l) => l.toLowerCase()));
    const matched: string[] = [];

    for (const row of data || []) {
      const rowLang = String(row.language || '').toLowerCase();
      if (rowLang && !langSet.has(rowLang)) continue;
      let slug = '';
      if (row.github_url) {
        try {
          const parts = new URL(row.github_url).pathname.replace(/^\/|\/$/g, '').split('/');
          if (parts.length >= 2) slug = `${parts[0]}/${parts[1]}`;
        } catch { /* ignore */ }
      }
      if (!slug && row.organization && row.name && !row.name.includes('/')) {
        slug = `${row.organization}/${row.name}`;
      }
      if (/^[a-zA-Z0-9._-]+\/[a-zA-Z0-9._-]+$/.test(slug)) {
        matched.push(slug);
      }
      if (matched.length >= 10) break;
    }

    return matched;
  } catch {
    return [];
  }
}

async function enrichReposWithHealth(
  repos: string[],
  ghToken?: string
): Promise<Record<string, RepoHealthRecord>> {
  const uniqueRepos = Array.from(
    new Set(repos.filter((repo) => /^[a-zA-Z0-9._-]+\/[a-zA-Z0-9._-]+$/.test(repo)))
  );
  if (uniqueRepos.length === 0) return {};

  const result: Record<string, RepoHealthRecord> = {};

  // 1. Check Redis cache first
  const healthHits = await searchCache.read(uniqueRepos.map(repo => "repo:health:v1:" + repo));
  const cachedEntries = uniqueRepos.map((repo, i) => ({ repo, data: healthHits[i] }));

  let missing: string[] = [];
  for (const entry of cachedEntries) {
    if (entry.data && typeof entry.data.health_score === "number") {
      result[entry.repo] = entry.data as RepoHealthRecord;
    } else {
      missing.push(entry.repo);
    }
  }

  // 2. Check Postgres repo_health table for fresh (< 7 days) records
  if (missing.length > 0) {
    const admin = getSafeAdminClient();
    if (admin) {
      try {
        const cutoffIso = new Date(Date.now() - 7 * 86400000).toISOString();
        const { data: rows } = await admin
          .from("repo_health")
          .select("*")
          .in("repo_full_name", missing)
          .gte("synced_at", cutoffIso);

        for (const row of rows || []) {
          result[row.repo_full_name] = row as RepoHealthRecord;
        }
        searchCache.write((rows || []).map((row: RepoHealthRecord) => [
          "repo:health:v1:" + row.repo_full_name, row, 43200,
        ]));
        missing = missing.filter((repo) => !result[repo]);
      } catch {
        // Table may not exist before migration; continue cleanly
      }
    }
  }

  // 3. On-demand GraphQL health fetch for remaining misses (cap 12 per request)
  if (missing.length > 0 && ghToken) {
    const onDemand = await fetchRepoHealthGraphQLBatch(missing.slice(0, 12), ghToken, 6);
    const onDemandRecords = Object.values(onDemand);
    for (const rec of onDemandRecords) {
      result[rec.repo_full_name] = rec;
    }
    searchCache.write(onDemandRecords.flatMap(rec => [
      ["repo:health:v1:" + rec.repo_full_name, rec, 43200],
      ["repo:meta:v1:" + rec.repo_full_name,
        { stars: rec.stars, pushed_at: rec.last_pushed_at, archived: rec.is_archived }, 43200],
    ]));

    if (onDemandRecords.length > 0) {
      const admin = getSafeAdminClient();
      if (admin) {
        background(Promise.resolve(admin.from("repo_health")
          .upsert(onDemandRecords, { onConflict: "repo_full_name" }))
          .then(({ error }) => {
            if (error) console.warn("Repository health update skipped");
          }));
      }
    }
  }

  return result;
}

const SMART_MATCH_LABEL_SYNONYMS: Record<string, string[]> = {
  "good first issue": ["good first issue"],
  "help wanted": ["help wanted"],
  beginner: ["beginner", "beginner-friendly", "good first issue"],
  easy: ["easy", "easy-fix", "good first issue"],
  starter: ["starter", "first-timers-only", "good first issue"],
  documentation: ["documentation", "docs"],
  docs: ["documentation", "docs"],
  bug: ["bug", "good first issue"],
  frontend: ["frontend", "ui", "good first issue"],
  ui: ["ui", "frontend", "good first issue"],
  testing: ["testing", "tests", "test", "good first issue"],
  tests: ["tests", "testing", "test", "good first issue"],
  enhancement: ["enhancement", "feature", "good first issue"],
  feature: ["feature", "enhancement", "good first issue"],
};

function interleaveBuckets<T>(buckets: T[][], limit: number): T[] {
  const result: T[] = [];
  const maxLen = Math.max(0, ...buckets.map((b) => b.length));
  for (let i = 0; i < maxLen && result.length < limit; i++) {
    for (const bucket of buckets) {
      if (i < bucket.length && result.length < limit) {
        result.push(bucket[i]);
      }
    }
  }
  return result;
}

const publicLanguage = (value: unknown) => typeof value === "string" && /^[\w.+# -]{0,50}$/.test(value);
const publicLabels = (values: unknown) => Array.isArray(values) &&
  values.every(label => typeof label === "string" && /^[\w .-]{1,60}$/.test(label));

async function fetchIssues(
  languages: any[],
  actor: SearchActor,
  preferredLabels?: string[],
  forceRefresh = false
): Promise<{ issues: any[]; widened: boolean }> {
  // Default labels if not specified
  const labels = preferredLabels && preferredLabels.length > 0
    ? preferredLabels
    : ["good first issue", "help wanted"];

  const langList = languages
    .slice(0, 3)
    .map((l: any) => String(typeof l === "string" ? l : l?.language || "").trim().toLowerCase())
    .filter(Boolean);
  const cacheKey = `issues:v7:${langList.join('_') || 'any'}:${[...labels].sort().join('_')}`;

  // Custom qualifiers can depend on the viewer (e.g. @me). Only cache plain filters.
  const shareable = langList.every(publicLanguage) && publicLabels(labels);
  if (shareable && !forceRefresh) {
    const cached = await redisGet(cacheKey);
    if (Array.isArray(cached?.issues) && cached.issues.length > 0) {
      return { issues: cached.issues, widened: Boolean(cached.widened) };
    }
  }

  await searchCache.checkCooldown(actor.id);
  const ghToken = await actor.getToken();
  const ghHeaders: Record<string, string> = {
    Accept: 'application/vnd.github.v3+json',
    'User-Agent': 'firstissue.dev',
    Authorization: `Bearer ${ghToken}`,
  };

  const formatLangQualifier = (lang: string) =>
    /\s/.test(lang) ? `language:"${lang}"` : `language:${lang}`;

  let limited: SearchLimit | undefined;
  const topLangs = langList.slice(0, 2);
  const seenIds = new Set<number>();
  const labelBuckets: any[][] = [];
  let incomplete = false;

  const runSearch = async (query: string, perPage = 25): Promise<any[]> => {
    if (limited) return [];
    try {
      const response = await fetch(
        `${GITHUB_API_BASE}/search/issues?q=${encodeURIComponent(query)}&sort=updated&order=desc&per_page=${perPage}`,
        { headers: ghHeaders }
      );
      await searchCache.checkLimit(response, actor.id);
      if (!response.ok) {
        throw new Error(`GitHub search error (${response.status})`);
      }
      const data = await response.json();
      if (!Array.isArray(data?.items)) throw new Error("Missing GitHub search items");
      if (data.incomplete_results) incomplete = true;
      return data.items;
    } catch (e) {
      incomplete = true;
      if (e instanceof GitHubReconnect) throw e;
      if (e instanceof SearchLimit) limited = e;
      else console.warn("GitHub candidate search unavailable");
      return [];
    }
  };

  // 2. Run valid single-language queries per selected label (avoiding broken parenthesized OR syntax)
  const searchLangs = topLangs.length > 0 ? topLangs : [""];
  for (const label of labels) {
    const bucket: any[] = [];
    const synonyms = SMART_MATCH_LABEL_SYNONYMS[label.toLowerCase()] || [label];
    const labelFilter =
      synonyms.length === 1
        ? `label:"${synonyms[0]}"`
        : `label:${synonyms.map((s) => `"${s}"`).join(",")}`;

    for (const lang of searchLangs) {
      const langQualifier = lang ? formatLangQualifier(lang) : "";
      const query = `state:open type:issue ${labelFilter} ${langQualifier} is:public no:assignee -linked:pr archived:false -label:wontfix -label:invalid -label:duplicate -label:stale`
        .replace(/\s+/g, ' ')
        .trim();

      const items = await runSearch(query, searchLangs.length > 1 ? 18 : 25);
      for (const issue of items) {
        if (!seenIds.has(issue.id) && !issue.pull_request && !issue.locked) {
          seenIds.add(issue.id);
          bucket.push(issue);
        }
      }
    }
    if (bucket.length > 0) {
      labelBuckets.push(bucket);
    }
  }

  // Pull additional vetted issues from matching trusted_repos (only when keptSlugs is non-empty!)
  const trustedBucket: any[] = [];
  const trustedSlugs = await fetchTrustedRepoSlugsForLanguages(langList);
  if (trustedSlugs.length > 0) {
    const labelUnion = `label:${labels.slice(0, 3).map((l) => `"${l}"`).join(',')}`;
    const baseTrusted = `state:open type:issue ${labelUnion} is:public no:assignee -linked:pr archived:false`;
    const keptSlugs: string[] = [];
    let len = baseTrusted.length;
    for (const slug of trustedSlugs) {
      const part = `repo:${slug}`;
      if (len + part.length + 1 > 245) break;
      keptSlugs.push(part);
      len += part.length + 1;
    }
    if (keptSlugs.length > 0) {
      const trustedQuery = `${baseTrusted} ${keptSlugs.join(' ')}`.trim();
      const trustedItems = await runSearch(trustedQuery, 20);
      for (const issue of trustedItems) {
        if (!seenIds.has(issue.id) && !issue.pull_request && !issue.locked) {
          seenIds.add(issue.id);
          trustedBucket.push({ ...issue, _fromTrustedRepo: true });
        }
      }
    }
  }
  if (trustedBucket.length > 0) {
    labelBuckets.push(trustedBucket);
  }

  // Round-robin interleave across label buckets so later labels are never starved by slicing
  let allIssues = interleaveBuckets(labelBuckets, 60);
  let widened = false;

  // 2b. Automatic widening cascade so paying users never dead-end on narrow label/language combos
  if (allIssues.length < 8) {
    widened = true;
    const primaryLang = topLangs[0] ? formatLangQualifier(topLangs[0]) : "";
    const wideQueries = [
      primaryLang
        ? `state:open type:issue label:"good first issue","help wanted" ${primaryLang} is:public no:assignee -linked:pr archived:false`
        : "",
      `state:open type:issue label:"good first issue" is:public no:assignee -linked:pr archived:false`,
    ].filter(Boolean);

    for (const wq of wideQueries) {
      if (allIssues.length >= 20) break;
      const fallbackItems = await runSearch(wq, 25);
      for (const issue of fallbackItems) {
        if (!seenIds.has(issue.id) && !issue.pull_request && !issue.locked) {
          seenIds.add(issue.id);
          allIssues.push(issue);
        }
      }
    }
  }

  console.log(`[fetchIssues] Total unique issues fetched: ${allIssues.length} (widened=${widened})`);

  if (limited && allIssues.length === 0) throw limited;
  if (allIssues.length === 0) {
    if (incomplete) throw new Error("GitHub search is temporarily unavailable.");
    // NEVER cache empty arrays in Redis
    return { issues: [], widened };
  }

  const repoNames = allIssues.map((issue: any) => issue.repository_url.split('/').slice(-2).join('/'));
  const healthMap = await enrichReposWithHealth(repoNames, ghToken);
  const missingMetaRepos = repoNames.filter((r) => !healthMap[r]);
  const repoMeta = missingMetaRepos.length > 0 ? await fetchRepoMetaBatch(missingMetaRepos, ghToken) : {};

  // 3. Format and enrich with quality signals, real repo stars, and repo_health
  const formattedIssues = allIssues.map((issue: any) => {
    const repoName = issue.repository_url.split('/').slice(-2).join('/');
    const health = healthMap[repoName] || null;
    const meta = repoMeta[repoName];
    return {
      id: issue.id,
      title: issue.title,
      body: stripTemplateNoise(issue.body, 450),
      labels: issue.labels.map((l: any) => l.name),
      repo: repoName,
      url: issue.html_url,
      created_at: issue.created_at,
      updated_at: issue.updated_at,
      comments: issue.comments,
      author_association: issue.author_association,
      user_avatar: issue.user?.avatar_url,
      from_trusted_repo: Boolean(issue._fromTrustedRepo),
      is_assigned: !!issue.assignee || (Array.isArray(issue.assignees) && issue.assignees.length > 0),
      created_days_ago: daysSince(issue.created_at),
      repo_stars: health?.stars ?? meta?.stars ?? issue.repository?.stargazers_count ?? null,
      repo_pushed_at: health?.last_pushed_at ?? meta?.pushed_at ?? null,
      repo_archived: health?.is_archived ?? meta?.archived ?? false,
      repo_health: health,
    };
  });

  // 4. Apply quality & excluded-label filters
  const filtered = formattedIssues.filter((issue: any) => {
    if (issue.is_assigned || issue.repo_archived) return false;
    if (issue.created_days_ago > 120 && issue.comments === 0) return false;
    const lowerLabels = (issue.labels || []).map((l: string) => String(l).toLowerCase());
    if (lowerLabels.some((l: string) => EXPLORE_EXCLUDED_LABEL_SET.has(l))) return false;
    return true;
  });

  // 5. Broaden pool with soft cap (max 4 per repo, max 45 total) for per-user client pre-ranking
  const repoCounts: Record<string, number> = {};
  const diverseIssues = filtered
    .filter((issue: any) => {
      repoCounts[issue.repo] = (repoCounts[issue.repo] || 0) + 1;
      return repoCounts[issue.repo] <= 4;
    })
    .slice(0, 45);

  console.log(`[fetchIssues] After filters: ${filtered.length} quality, ${diverseIssues.length} pool`);

  // Partial searches can still supply candidates, but should never replace a healthy cache.
  if (limited && !diverseIssues.length) throw limited;
  if (incomplete && !diverseIssues.length) throw new Error("GitHub search is temporarily unavailable.");
  if (shareable && !incomplete && diverseIssues.length > 0) {
    await redisSet(cacheKey, { issues: diverseIssues, widened }, widened ? 900 : 7200);
  }

  return { issues: diverseIssues, widened };
}

const EXPLORE_QUERY_EXCLUDED_LABELS = ["wontfix", "invalid", "duplicate", "stale"];

const EXPLORE_EXCLUDED_LABELS = [
  "wontfix",
  "won't fix",
  "invalid",
  "duplicate",
  "stale",
  "spam",
  "blocked",
  "on hold",
  "not planned",
  "need more info",
  "needs info",
  "needs-info",
  "needs triage",
  "cannot reproduce",
  "question",
  "discussion",
];

const EXPLORE_EXCLUDED_LABEL_SET = new Set(EXPLORE_EXCLUDED_LABELS);

async function fetchRepoMetaBatch(
  repos: string[],
  ghToken: string
): Promise<Record<string, { stars: number; pushed_at: string | null; archived: boolean }>> {
  const uniqueRepos = Array.from(
    new Set(
      repos.filter((repo) => /^[a-zA-Z0-9._-]+\/[a-zA-Z0-9._-]+$/.test(repo))
    )
  );
  if (uniqueRepos.length === 0) return {};

  const result: Record<string, { stars: number; pushed_at: string | null; archived: boolean }> = {};
  const metaHits = await searchCache.read(uniqueRepos.map(repo => "repo:meta:v1:" + repo));
  const cachedEntries = uniqueRepos.map((repo, i) => ({ repo, data: metaHits[i] }));

  const missing: string[] = [];
  for (const entry of cachedEntries) {
    if (entry.data && typeof entry.data.stars === "number") {
      result[entry.repo] = entry.data;
    } else {
      missing.push(entry.repo);
    }
  }

  if (missing.length === 0) return result;

  // Query missing repos in chunks of 30 via GraphQL aliases.
  for (let i = 0; i < missing.length; i += 30) {
    const chunk = missing.slice(i, i + 30);
    const fields = chunk
      .map((fullName, idx) => {
        const [owner, name] = fullName.split("/");
        return `r${idx}: repository(owner: "${owner}", name: "${name}") { stargazerCount pushedAt isArchived }`;
      })
      .join("\n");

    try {
      const gqlRes = await fetch(`${GITHUB_API_BASE}/graphql`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${ghToken}`,
          "Content-Type": "application/json",
          "User-Agent": "firstissue.dev",
        },
        body: JSON.stringify({ query: `query {\n${fields}\n}` }),
      });

      if (!gqlRes.ok) continue;
      const payload = await gqlRes.json();
      const data = payload?.data || {};

      chunk.forEach((fullName, idx) => {
        const node = data[`r${idx}`];
        if (!node) return;
        const meta = {
          stars: Number(node.stargazerCount ?? 0),
          pushed_at: node.pushedAt ?? null,
          archived: Boolean(node.isArchived),
        };
        result[fullName] = meta;
      });
      searchCache.write(chunk.filter(name => result[name]).map(name => [
        "repo:meta:v1:" + name, result[name], 43200,
      ]));
    } catch {
      console.warn("[github-data] Metadata batch unavailable");
    }
  }

  return result;
}

async function findStarredReposForExplore(
  language: string,
  minStars: number,
  ghToken: string,
  owner: string
): Promise<string[]> {
  const cleanLang = (language || "").trim();
  const cacheKey = `explore:repos:v2:${cleanLang || "all"}:${minStars}`;
  const cached = publicLanguage(cleanLang) ? await redisGet(cacheKey) : null;
  if (Array.isArray(cached) && cached.length > 0) return cached;

  const langPart = cleanLang
    ? /\s/.test(cleanLang)
      ? `language:"${cleanLang}"`
      : `language:${cleanLang}`
    : "";

  const headers: Record<string, string> = {
    Accept: "application/vnd.github.v3+json",
    "User-Agent": "firstissue.dev",
    Authorization: `Bearer ${ghToken}`,
  };

  for (const extra of ["good-first-issues:>0", ""]) {
    const q = `stars:>=${minStars} archived:false is:public ${langPart} ${extra}`.replace(/\s+/g, " ").trim();
    try {
      const res = await fetch(
        `${GITHUB_API_BASE}/search/repositories?q=${encodeURIComponent(q)}&sort=updated&order=desc&per_page=15`,
        { headers }
      );
      await searchCache.checkLimit(res, owner);
      if (!res.ok) continue;
      const data = await res.json();
      const repoItems = (data.items || []).filter((r: any) => Boolean(r?.full_name));
      if (repoItems.length > 0) {
        const repos = repoItems.map((r: any) => r.full_name);
        searchCache.write([
          ...(publicLanguage(cleanLang) ? [[cacheKey, repos, 1800] as [string, string[], number]] : []),
          ...repoItems.map((r: any): [string, unknown, number] => [
            "repo:meta:v1:" + r.full_name,
            { stars: Number(r.stargazers_count ?? 0), pushed_at: r.pushed_at ?? null, archived: Boolean(r.archived) },
            43200,
          ]),
        ]);
        return repos;
      }
    } catch (e) {
      if (e instanceof SearchLimit || e instanceof GitHubReconnect) throw e;
      console.warn("GitHub repository search unavailable");
    }
  }

  return [];
}

async function exploreSearch(actor: SearchActor, {
  labels = [],
  language = "",
  keywords = "",
  sort = "updated",
  minStars = 0,
  trending = false,
  page = 1,
}: {
  labels?: string[];
  language?: string;
  keywords?: string;
  sort?: string;
  minStars?: number;
  trending?: boolean;
  page?: number;
}) {
  const ghToken = await actor.getToken();
  const minStarsInt = Math.max(0, parseInt(String(minStars || 0), 10) || 0);
  // At 30 per page the final ten of GitHub's 1,000 results are on page 34.
  const safePage = Math.max(1, Math.min(Math.ceil(1000 / 30), parseInt(String(page || 1), 10) || 1));

  let repoQualifiers: string[] = [];
  if (minStarsInt > 0 && !(keywords || "").trim()) {
    repoQualifiers = await findStarredReposForExplore(language, minStarsInt, ghToken, actor.id);
  }

  const excluded = EXPLORE_QUERY_EXCLUDED_LABELS.map((l) => `-label:${l}`).join(" ");
  const parts = [
    "state:open",
    "type:issue",
    "is:public",
    "no:assignee",
    "-linked:pr",
    "archived:false",
  ];
  if (repoQualifiers.length === 0) {
    parts.push(excluded);
  }

  const cleanLabels = (Array.isArray(labels) ? labels : [])
    .map((l) => String(l || "").trim())
    .filter(Boolean);
  if (cleanLabels.length === 1) {
    parts.push(`label:"${cleanLabels[0]}"`);
  } else if (cleanLabels.length > 1) {
    parts.push(`label:${cleanLabels.map((l) => `"${l}"`).join(",")}`);
  }

  const cleanLang = String(language || "").trim();
  if (cleanLang && repoQualifiers.length === 0) {
    parts.push(/\s/.test(cleanLang) ? `language:"${cleanLang}"` : `language:${cleanLang}`);
  }

  if (trending) {
    const sinceDate = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
    parts.push(`created:>=${sinceDate}`);
  }

  const cleanKeywords = String(keywords || "").trim();
  let runningLen = parts.join(" ").length + (cleanKeywords ? cleanKeywords.length + 1 : 0);
  let addedRepos = 0;
  for (const repo of repoQualifiers) {
    if (addedRepos >= 8) break;
    const term = `repo:${repo}`;
    if (runningLen + term.length + 1 > 245) break;
    parts.push(term);
    runningLen += term.length + 1;
    addedRepos += 1;
  }

  if (cleanKeywords) {
    parts.push(cleanKeywords);
  }

  const query = parts.join(" ");
  const githubSort = trending
    ? "interactions"
    : sort === "created"
      ? "created"
      : "updated";

  const headers: Record<string, string> = {
    Accept: "application/vnd.github.v3+json",
    "User-Agent": "firstissue.dev",
    Authorization: `Bearer ${ghToken}`,
  };

  const response = await fetch(
    `${GITHUB_API_BASE}/search/issues?q=${encodeURIComponent(query)}&sort=${githubSort}&order=desc&per_page=30&page=${safePage}`,
    { headers }
  );

  await searchCache.checkLimit(response, actor.id);
  if (!response.ok) throw new Error("GitHub search failed (" + response.status + ")");

  const data = await response.json();
  if (data.incomplete_results || !Array.isArray(data.items)) {
    throw new Error("Incomplete GitHub search response");
  }
  const rawItems: any[] = data.items;

  const repoNames = rawItems
    .map((issue: any) => issue.repository_url?.split("/").slice(-2).join("/"))
    .filter(Boolean);
  const healthMap = await enrichReposWithHealth(repoNames, ghToken);
  const missingMetaRepos = repoNames.filter((r) => !healthMap[r]);
  const repoMeta = missingMetaRepos.length > 0 ? await fetchRepoMetaBatch(missingMetaRepos, ghToken) : {};

  const enrichedItems = rawItems.map((issue: any) => {
    const repoName = issue.repository_url?.split("/").slice(-2).join("/") || "";
    const health = healthMap[repoName] || null;
    const meta = repoMeta[repoName];
    return {
      ...issue,
      repo_stars: health?.stars ?? meta?.stars ?? null,
      repo_pushed_at: health?.last_pushed_at ?? meta?.pushed_at ?? null,
      repo_archived: health?.is_archived ?? meta?.archived ?? false,
      repo_health: health,
    };
  });

  const hasKnownStars = enrichedItems.some((item: any) => typeof item.repo_stars === "number");

  const items = enrichedItems.filter((issue: any) => {
    if (issue.pull_request || issue.locked || issue.repo_archived) return false;
    if (issue.assignee || (Array.isArray(issue.assignees) && issue.assignees.length > 0)) return false;
    const labelNames = (issue.labels || []).map((l: any) =>
      String(typeof l === "string" ? l : l?.name || "").trim().toLowerCase()
    );
    if (labelNames.some((l: string) => EXPLORE_EXCLUDED_LABEL_SET.has(l))) return false;
    if (daysSince(issue.created_at) > 180 && (issue.comments ?? 0) === 0) return false;
    if (minStarsInt > 0) {
      if (typeof issue.repo_stars === "number") {
        if (issue.repo_stars < minStarsInt) return false;
      } else if (hasKnownStars) {
        return false;
      }
    }
    return true;
  });

  return {
    items,
    total_count: Math.min(Number(data.total_count ?? 0), 1000),
    raw_count: rawItems.length,
  };
}

// Public all-time contribution totals (account creation through today) for any
// GitHub user, via GraphQL contributionsCollection across contributionYears.
// Works for a logged-out visitor because it uses a SERVER token (GITHUB_API_TOKEN)
// rather than the viewer's — numbers reflect PUBLIC contributions up to date.
async function getContributionStats(username: string) {
  if (!/^[a-z0-9-]{1,39}$/i.test(username)) throw new Error('Invalid GitHub username');
  const cacheKey = `contribstats:v3:${username}`;
  const cached = await redisGet(cacheKey);
  if (cached) return cached;

  const ghToken = Deno.env.get("GITHUB_API_TOKEN");
  if (!ghToken) throw new Error("No GitHub token available for contribution stats");

  const headers = {
    Authorization: `Bearer ${ghToken}`,
    "Content-Type": "application/json",
    "User-Agent": "firstissue.dev",
  };

  // Step 1: Fetch contributionYears + bio (+ default 1y collection as fallback)
  const yearsQuery = `query($login:String!){
    user(login:$login){
      bio
      contributionsCollection{
        contributionYears
        totalCommitContributions
        totalPullRequestContributions
        contributionCalendar{ totalContributions }
      }
    }
  }`;

  const res = await fetch(`${GITHUB_API_BASE}/graphql`, {
    method: "POST",
    headers,
    body: JSON.stringify({ query: yearsQuery, variables: { login: username } }),
  });

  if (!res.ok) throw new Error(`GitHub GraphQL error: ${res.status}`);
  const json = await res.json();
  const ghUser = json?.data?.user;
  const cc = ghUser?.contributionsCollection;
  if (!cc) throw new Error("User not found or no contribution data");

  function totals(collection: any) {
    const values = {
      totalContributions: collection?.contributionCalendar?.totalContributions,
      totalCommits: collection?.totalCommitContributions,
      totalPRs: collection?.totalPullRequestContributions,
    };
    return Object.values(values).every(n => Number.isSafeInteger(n) && n >= 0) ? values : null;
  }

  // The default collection covers the last year. Advertise all-time coverage
  // only when every requested year has a complete, error-free response.
  const recent = totals(cc);
  if (!recent || json.errors?.length) throw new Error("Incomplete GitHub statistics");
  const bio = typeof ghUser?.bio === "string" ? ghUser.bio.trim() : "";
  const fallback = { ...recent, period: "last_year", bio };
  const now = new Date();
  const currentYear = now.getUTCFullYear();
  const years: number[] = cc.contributionYears;
  if (!Array.isArray(years) || !years.length || new Set(years).size !== years.length ||
      years.some(year => !Number.isInteger(year) || year < 2008 || year > currentYear)) return fallback;

  const selections = years.map(year => {
    const to = year === currentYear ? now.toISOString() : `${year}-12-31T23:59:59Z`;
    return `y${year}: contributionsCollection(from:"${year}-01-01T00:00:00Z", to:"${to}"){
      totalCommitContributions
      totalPullRequestContributions
      contributionCalendar{ totalContributions }
    }`;
  });
  const query = `query($login:String!){ user(login:$login){ ${selections.join("\n")} } }`;
  const stats = { totalContributions: 0, totalCommits: 0, totalPRs: 0, period: "all_time", bio };
  try {
    const allTimeRes = await fetch(`${GITHUB_API_BASE}/graphql`, {
      method: "POST", headers, body: JSON.stringify({ query, variables: { login: username } }),
    });
    if (!allTimeRes.ok) return fallback;
    const result = await allTimeRes.json();
    if (result.errors?.length) return fallback;
    for (const year of years) {
      const slice = totals(result.data?.user?.[`y${year}`]);
      if (!slice) return fallback;
      stats.totalContributions += slice.totalContributions;
      stats.totalCommits += slice.totalCommits;
      stats.totalPRs += slice.totalPRs;
    }
  } catch {
    return fallback;
  }

  // Cache 6h — contribution graph doesn't change minute-to-minute.
  await redisSet(cacheKey, stats, 21600);
  return stats;
}

async function parseNaturalQuery(queryText: string) {
  const clean = String(queryText || "").trim();
  if (!clean || clean.length > 512) return { fallback: true };

  const cacheKey = `nlq:v2:${clean.toLowerCase()}`;
  const cached = await redisGet(cacheKey);
  if (cached) return cached;

  const XAI_API_KEY = Deno.env.get("XAI_API_KEY");
  if (!XAI_API_KEY) {
    return { fallback: true };
  }

  try {
    const res = await fetch("https://api.x.ai/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${XAI_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "grok-4.3",
        temperature: 0.1,
        max_tokens: 220,
        messages: [
          {
            role: "system",
            content:
              'Convert a developer open-source issue search sentence into strict JSON. Allowed languages: typescript, javascript, python, go, rust, java, c++, c#, php, swift, ruby, kotlin, dart, or "". Allowed labels: "good first issue", "help wanted", "beginner friendly", "documentation", "bug". Allowed sort: "best", "health", "updated", "created". Output ONLY JSON: {"language":"","labels":["good first issue"],"keywords":"","minStars":"0","sort":"best","summary":""}',
          },
          { role: "user", content: clean },
        ],
      }),
    });

    if (!res.ok) return { fallback: true };
    const aiData = await res.json();
    const content = aiData?.choices?.[0]?.message?.content;
    if (!content) return { fallback: true };

    const parsed = JSON.parse(content.replace(/```json\n?/g, "").replace(/```\n?/g, "").trim());
    const normalized = {
      fallback: false,
      language: typeof parsed.language === "string" ? parsed.language.toLowerCase() : "",
      labels: Array.isArray(parsed.labels) && parsed.labels.length > 0 ? parsed.labels : ["good first issue"],
      keywords: typeof parsed.keywords === "string" ? parsed.keywords.trim() : "",
      minStars: String(Math.max(0, Math.min(10000, parseInt(parsed.minStars || "0", 10) || 0))),
      sort: ["best", "health", "updated", "created"].includes(parsed.sort) ? parsed.sort : "best",
      summary: typeof parsed.summary === "string" ? parsed.summary.trim() : "",
    };

    await redisSet(cacheKey, normalized, 86400);
    return normalized;
  } catch {
    return { fallback: true };
  }
}

serve(monitorEdge("github-data", async (req: Request, metrics) => {
  const corsHeaders = getCorsHeaders(req);
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const body = await req.json();
    const { action, username, languages, preferredLabels } = body;
    metrics.action = action === "exploreSearch" && body.trending ? "trending" : action;

    if (!action) {
      return new Response(JSON.stringify({ error: "Missing action" }), { 
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } 
      });
    }

    if (action === "exactIssue") {
      const { repo, number } = body;
      if (typeof repo !== "string" || !/^[\w-]+\/[\w.-]+$/.test(repo) ||
          /^\.{1,2}$/.test(repo.split("/")[1]) || !Number.isSafeInteger(number) || number < 1) {
        return Response.json({ error: "Invalid issue." }, { status: 400, headers: corsHeaders });
      }
      const { data: { user }, error } = await createUserClient(req).auth.getUser();
      if (error || !user) return Response.json({ error: "Sign in first." }, { status: 401, headers: corsHeaders });
      const connection = await storedGitHubToken(createAdminClient(), user.id);
      const headers = { ...corsHeaders, "Cache-Control": "private, no-store" };
      if (!connection) {
        metrics.fallback = true;
        return Response.json({ status: 401, issue: {} }, { headers });
      }
      const response = await fetch(`${GITHUB_API_BASE}/repos/${repo}/issues/${number}`, {
        headers: { Accept: "application/vnd.github+json", Authorization: `Bearer ${connection}` },
      });
      metrics.upstreamStatus = response.status;
      const rateHeaders: Record<string, string> = {};
      for (const key of ["retry-after", "x-ratelimit-remaining", "x-ratelimit-reset"]) {
        const value = response.headers.get(key);
        if (value) rateHeaders[key] = value;
      }
      // Keep GitHub status distinct from a Supabase authentication failure.
      return Response.json({
        status: response.status, issue: await response.json().catch(() => ({})), headers: rateHeaders,
      }, { headers });
    }

    if (action === "extractProfile" || action === "fetchIssues" || action === "exploreSearch") {
      const actor = await searchActor(req);
      const headers = { ...corsHeaders, "Cache-Control": "private, no-store" };
      if (!actor) return Response.json({ code: "SIGN_IN_REQUIRED" }, { status: 401, headers });

      if (action === "extractProfile") {
        if (typeof username !== "string" || !/^[a-z0-9-]{1,39}$/i.test(username)) {
          return Response.json({ error: "Invalid GitHub username" }, { status: 400, headers });
        }
        return Response.json({ profile: await extractProfile(username, actor) }, { headers });
      }

      if (action === "fetchIssues") {
        if (!Array.isArray(languages)) {
          return Response.json({ error: "Missing or invalid languages" }, { status: 400, headers });
        }
        const candidates = await fetchIssues(languages, actor, preferredLabels, Boolean(body.forceRefresh));
        return Response.json(candidates, { headers });
      }

      const options = {
        labels: body.labels,
        language: body.language,
        keywords: body.keywords,
        sort: body.sort,
        minStars: body.minStars,
        trending: body.trending,
        page: body.page,
      };
      // Only common first-page searches are shared. Do not serialize a
      // connection, free-form query or viewer-specific qualifier into Redis.
      const cacheable = !options.keywords && (options.page ?? 1) === 1 &&
        publicLanguage(options.language ?? "") && publicLabels(options.labels ?? []);
      const result = await searchCache.search(actor.id, JSON.stringify(options),
        () => exploreSearch(actor, options), cacheable, state => { metrics.cache = state; });
      return Response.json(result, { headers });
    }

    if (action === "contributionStats") {
      if (!username) throw new Error("Missing username");
      const stats = await getContributionStats(username);
      return new Response(JSON.stringify({ stats }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "parseNaturalQuery") {
      if (!body.query) throw new Error("Missing query");
      const parsed = await parseNaturalQuery(body.query);
      metrics.fallback = Boolean(parsed.fallback);
      return new Response(JSON.stringify(parsed), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    throw new Error("Invalid action");

  } catch (error: any) {
    if (error instanceof GitHubReconnect) {
      return Response.json({ code: "GITHUB_RECONNECT", error: error.message }, {
        status: 409, headers: { ...corsHeaders, "Cache-Control": "no-store" },
      });
    }
    if (error instanceof SearchLimit) {
      return Response.json({ code: "GITHUB_RATE_LIMIT", retryAfter: error.retryAfter }, {
        status: 429,
        headers: { ...corsHeaders, "Retry-After": String(error.retryAfter),
          "Access-Control-Expose-Headers": "Retry-After", "Cache-Control": "no-store" },
      });
    }
    console.error("github-data request failed");
    return new Response(JSON.stringify({ error: "GitHub request failed." }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } 
    });
  }
}));
