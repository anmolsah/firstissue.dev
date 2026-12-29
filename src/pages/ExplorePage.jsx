import { Panorama } from "../components/Valley";
import React, { useState, useEffect, useRef, useMemo, lazy, Suspense } from "react";
import { useAuth } from "../contexts/AuthContext";
import { Navigate, useNavigate, useLocation } from "react-router-dom";
import IssueDetailPage from "./IssueDetailPage";
import { parseIssueTarget } from "../utils/issueDeepLink";
import {
  useBookmarks,
  bookmarkQuery,
  useAddBookmark,
  useRemoveBookmark,
  bookmarkKeys,
} from "../hooks/queries/useBookmarks";
import {
  useQuery,
  useInfiniteQuery,
  useQueryClient,
  keepPreviousData,
} from "@tanstack/react-query";
import SmartMatchTab from "../components/SmartMatchTab";
import AppSidebar from "../components/AppSidebar";
import MobileBottomNav from "../components/MobileBottomNav";
import ContributionKitModal from "../components/ContributionKitModal";
import AddProjectModal from "../components/AddProjectModal";
import { GSOC_SECTION, GSOC_TAB_ID, isGsocSectionLive } from "../config/gsoc";
import { loadGsocTab, preloadGsoc } from "../components/gsoc/gsocData";
import prCommunityProjects from "../../data/community-projects.json";
import {
  buildGitHubIssueSearchQuery,
  filterStaleIssues,
  scoreIssueReadiness,
  enrichAndSortIssues,
  formatCompactNumber,
} from "../utils/issueQualityFilter";
import {
  EXPLORE_PRESETS,
  looksLikeNaturalLanguage,
  matchesIndexedKeywords,
  parseNaturalLanguageQuery,
} from "../utils/naturalLanguageSearch";
import { applyUserAffinity } from "../utils/userAffinity";
import {
  fetchUserAffinitySignals,
  recordDismissal,
  undoDismissal,
  clearAllDismissals,
  recordPositiveSignal,
} from "../services/userSignals";
import { waitForGitHubConnection } from "../services/sessionObserver";
import { checkSearchResponse, mapInBatches } from "../utils/searchBackoff";
import { useSearchCooldown } from "../hooks/useSearchCooldown";
import { getCache, setCache } from "../utils/cache";
import {
  Search,
  Bookmark,
  BookmarkCheck,
  Star,
  ChevronDown,
  Command,
  Loader2,
  ExternalLink,
  Shield,
  GitPullRequest,
  Rocket,
  Globe,
  Wrench,
  RefreshCw,
  Plus,
  SlidersHorizontal,
  X,
  MessageSquare,
  Sparkles,
  Activity,
  EyeOff,
  Layers,
  Wand2,
  RotateCcw,
  Award,
} from "lucide-react";
import { supabase } from "../lib/supabase";
import { withUTM } from "../utils/utm";
import { trackIssueClick } from "../utils/analytics";
import { clearPostLoginRedirect, resolveExploreReturn } from "../utils/postLoginRedirect";
import { exploreLinkFilters } from "../utils/exploreLinkFilters";
import {
  diversifyByRepo,
  mergeCommunityFirst,
} from "../utils/issueDiversity";

// Seasonal GSoC tab: loaded on demand and shown only while src/config/gsoc.js says it's live.
const GsocTab = lazy(loadGsocTab);
const GSOC_LIVE = isGsocSectionLive();
const EXPLORE_TABS = ["all", "trending", "trusted", "community", ...(GSOC_LIVE ? [GSOC_TAB_ID] : []), "startups", "smart"];

const formatTimeAgo = (dateString) => {
  const date = new Date(dateString);
  const now = new Date();
  const diffHours = Math.abs(now - date) / 36e5;
  if (diffHours < 24) return `${Math.ceil(diffHours)}h ago`;
  const diffDays = Math.ceil(diffHours / 24);
  return `${diffDays}d ago`;
};

const LANGUAGES = [
  { name: "TypeScript", dot: "#3B82F6" },
  { name: "JavaScript", dot: "#EAB308" },
  { name: "Python", dot: "#60A5FA" },
  { name: "Go", dot: "#22D3EE" },
  { name: "Rust", dot: "#F97316" },
  { name: "Java", dot: "#EF4444" },
  { name: "C++", dot: "#38BDF8" },
  { name: "C#", dot: "#A8ADB6" },
  { name: "PHP", dot: "#94A3B8" },
  { name: "Swift", dot: "#FB923C" },
  { name: "Ruby", dot: "#F87171" },
  { name: "Kotlin", dot: "#F59E0B" },
  { name: "Dart", dot: "#34D399" },
  { name: "C", dot: "#A8ADB6" },
  { name: "Scala", dot: "#F87171" },
  { name: "Elixir", dot: "#C084FC" },
];

const LABEL_OPTIONS = [
  { id: "good first issue", label: "Good First Issue" },
  { id: "help wanted", label: "Help Wanted" },
  { id: "beginner friendly", label: "Beginner Friendly" },
  { id: "hacktoberfest", label: "Hacktoberfest" },
  { id: "documentation", label: "Documentation" },
  { id: "bug", label: "Bug Fix" },
];

const EXPLORE_STALE_TIME = 5 * 60 * 1000; // 5 minutes
const EXPLORE_GC_TIME = 15 * 60 * 1000; // 15 minutes

const DEFAULT_EXPLORE_FILTERS = {
  language: "",
  labels: ["good first issue"],
  keywords: "",
  sort: "updated",
  minStars: "0",
};

function refineSearchFilters(local, suggestion) {
  const labels = Array.isArray(suggestion.labels)
    ? suggestion.labels.filter(id => LABEL_OPTIONS.some(label => label.id === id))
    : [];
  const stars = Number(suggestion.minStars);
  return {
    language: local.language || LANGUAGES.find(lang =>
      lang.name.toLowerCase() === suggestion.language
    )?.name.toLowerCase() || "",
    labels: labels.length ? [...new Set([...local.labels, ...labels])] : local.labels,
    keywords: typeof suggestion.keywords === "string" && suggestion.keywords.trim() || local.keywords,
    minStars: Number.isInteger(stars) && stars > 0 && stars <= 10000 && local.minStars === "0"
      ? String(stars) : local.minStars,
    sort: ["health", "updated", "created"].includes(suggestion.sort) ? suggestion.sort : local.sort,
  };
}

// Preserves active tab & filter state across intra-session sidebar navigation
const defaultSession = {
  selectedTab: "all",
  filters: DEFAULT_EXPLORE_FILTERS,
  searchDraft: "",
  activePresetId: null,
  nlSummary: "",
};
let lastSession = defaultSession;

// Only the current OAuth
// session may authenticate direct requests to GitHub during an outage.
async function getClientGithubHeaders() {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.provider_token;
  if (!token) throw new Error("GitHub live search is unavailable. Please retry later.");
  return {
    Accept: "application/vnd.github+json",
    Authorization: `Bearer ${token}`,
  };
}

const enrichClientIssuesWithRepoMeta = async (rawItems, minStarsInt, trustedReposList = [], signal) => {
  const trustedStarMap = new Map(
    (trustedReposList || []).map((repo) => [
      repo.full_name || `${repo.owner}/${repo.name}`,
      repo.stars,
    ])
  );

  const repoNames = Array.from(
    new Set(
      rawItems
        .map((item) => item.repository_url?.split("/").slice(-2).join("/"))
        .filter(Boolean)
    )
  );

  const metaMap = new Map();
  const healthMap = new Map();
  const uncached = [];

  if (repoNames.length > 0) {
    try {
      const { data: healthRows, error: healthErr } = await supabase
        .from("repo_health")
        .select("*")
        .in("repo_full_name", repoNames);
      if (!healthErr && Array.isArray(healthRows)) {
        for (const row of healthRows) {
          healthMap.set(row.repo_full_name, row);
          metaMap.set(row.repo_full_name, {
            stars: Number(row.stars ?? 0),
            pushed_at: row.last_pushed_at ?? null,
            archived: Boolean(row.is_archived),
          });
        }
      }
    } catch {
      // Table may not be migrated yet; continue silently
    }
  }

  for (const repoName of repoNames) {
    if (metaMap.has(repoName)) continue;
    const cached = getCache(`repo_meta_v1_${repoName}`);
    if (cached && typeof cached.stars === "number") {
      metaMap.set(repoName, cached);
      continue;
    }
    if (trustedStarMap.has(repoName) && typeof trustedStarMap.get(repoName) === "number") {
      const meta = { stars: trustedStarMap.get(repoName), pushed_at: null, archived: false };
      metaMap.set(repoName, meta);
      continue;
    }
    uncached.push(repoName);
  }

  if (uncached.length > 0 && minStarsInt > 0) {
    const headers = await getClientGithubHeaders();
    let throttled = false;
    await mapInBatches(uncached.slice(0, 24), 4, async (fullName) => {
      if (throttled || signal?.aborted) return;
      try {
        const res = await fetch(`https://api.github.com/repos/${fullName}`, {
          headers, signal,
        });
        if ([401, 403, 429].includes(res.status)) throttled = true;
        if (!res.ok) return;
        const repo = await res.json();
        const meta = {
          stars: Number(repo.stargazers_count ?? 0),
          pushed_at: repo.pushed_at ?? null,
          archived: Boolean(repo.archived),
        };
        metaMap.set(fullName, meta);
        setCache(`repo_meta_v1_${fullName}`, meta, 6 * 60 * 60 * 1000);
      } catch {
        // Metadata is optional. Keep the issue results during an outage.
      }
    });
  }

  return rawItems.map((item) => {
    const repoName = item.repository_url?.split("/").slice(-2).join("/") || "";
    const meta = metaMap.get(repoName);
    const health = healthMap.get(repoName) || null;
    if (!meta && !health) return item;
    return {
      ...item,
      repo_stars: meta?.stars ?? item.repo_stars ?? null,
      repo_pushed_at: meta?.pushed_at ?? item.repo_pushed_at ?? null,
      repo_archived: meta?.archived ?? item.repo_archived ?? false,
      repo_health: health || item.repo_health || null,
    };
  });
};

const findClientReposByStars = async (language, minStarsInt, signal) => {
  const cacheKey = `explore_repos_v2_${language || "all"}_${minStarsInt}`;
  const cached = getCache(cacheKey);
  if (Array.isArray(cached) && cached.length > 0) return cached;

  const cleanLang = (language || "").trim();
  const langPart = cleanLang
    ? /\s/.test(cleanLang)
      ? `language:"${cleanLang}"`
      : `language:${cleanLang}`
    : "";

  for (const extra of ["good-first-issues:>0", ""]) {
    const repoQuery = `stars:>=${minStarsInt} archived:false is:public ${langPart} ${extra}`
      .replace(/\s+/g, " ")
      .trim();
    try {
      const res = await fetch(
        `https://api.github.com/search/repositories?q=${encodeURIComponent(repoQuery)}&sort=updated&order=desc&per_page=15`,
        { headers: await getClientGithubHeaders(), signal }
      );
      await checkSearchResponse(res, { directGitHub: true });
      if (!res.ok) continue;
      const data = await res.json();
      const repoItems = (data.items || []).filter((repo) => Boolean(repo?.full_name));
      if (repoItems.length > 0) {
        const repos = repoItems.map((repo) => {
          setCache(
            `repo_meta_v1_${repo.full_name}`,
            {
              stars: Number(repo.stargazers_count ?? 0),
              pushed_at: repo.pushed_at ?? null,
              archived: Boolean(repo.archived),
            },
            6 * 60 * 60 * 1000
          );
          return repo.full_name;
        });
        setCache(cacheKey, repos, 10 * 60 * 1000);
        return repos;
      }
    } catch (error) {
      if (error.retryAt || error.authRequired || signal?.aborted) throw error;
      // Ignore transient repo lookup failure and fall back to unrestricted issue search
    }
  }

  return [];
};

const trustedRepoQuery = {
  queryKey: ["explore", "trusted_repos"],
  queryFn: async () => {
    const { data, error } = await supabase
      .from("trusted_repos")
      .select("*")
      .eq("is_active", true)
      .order("stars", { ascending: false })
      .limit(69);
    if (error) throw error;
    return data || [];
  },
  staleTime: EXPLORE_STALE_TIME,
  gcTime: EXPLORE_GC_TIME,
};

const fetchExploreIssuesPage = async ({
  signal,
  pageParam = 1,
  labels,
  language,
  keywords,
  sort,
  minStarsInt,
  isTrending,
  getTrustedRepos,
}) => {
  let rawItems = [];
  let rawCount = 0;
  let rawTotalCount = 0;
  let loadedViaEdge = false;
  let stale = false;

  // The Edge Function authenticates the caller and retrieves their saved GitHub connection.
  await waitForGitHubConnection();
  signal?.throwIfAborted();
  try {
    const { data: edgeData, error: edgeError } = await supabase.functions.invoke("github-data", {
      signal,
      body: {
        action: "exploreSearch",
        labels,
        language,
        keywords,
        sort,
        minStars: minStarsInt,
        trending: isTrending,
        page: pageParam,
      },
    });
    await checkSearchResponse(edgeError?.context);
    if (!edgeError && !edgeData?.incomplete_results && Array.isArray(edgeData?.items)) {
      rawItems = edgeData.items;
      rawCount = Number(edgeData.raw_count ?? edgeData.items.length);
      rawTotalCount = Number(edgeData.total_count ?? edgeData.items.length);
      loadedViaEdge = true;
      stale = Boolean(edgeData.stale);
    }
  } catch (error) {
    if (error.retryAt || error.authRequired || signal?.aborted) throw error;
    await checkSearchResponse(error.context);
    // Fallback smoothly to direct GitHub Search API when Edge Function is unavailable
  }

  // 2. Direct GitHub Search API fallback
  if (!loadedViaEdge) {
    signal?.throwIfAborted();
    // Only the direct fallback needs trusted stars. Fetch in parallel with GitHub.
    const trusted = getTrustedRepos?.().catch(() => []) ?? [];
    let extraRepoQualifiers = [];
    if (minStarsInt > 0 && !keywords.trim()) {
      extraRepoQualifiers = await findClientReposByStars(language, minStarsInt, signal);
    }

    const query = buildGitHubIssueSearchQuery({
      labels,
      language: extraRepoQualifiers.length === 0 ? language : "",
      keywords,
      trending: isTrending,
      trendingDays: 30,
      extraRepoQualifiers,
    });

    const githubSort = isTrending
      ? "interactions"
      : sort === "created"
        ? "created"
        : "updated";

    const response = await fetch(
      `https://api.github.com/search/issues?q=${encodeURIComponent(
        query
      )}&sort=${githubSort}&order=desc&per_page=30&page=${pageParam}`,
      { headers: await getClientGithubHeaders(), signal }
    );

    await checkSearchResponse(response, { directGitHub: true });
    if (!response.ok) {
      if (response.status === 403 || response.status === 429) {
        throw new Error("GitHub limited this search. Please try again in a few minutes.");
      }
      if (response.status === 422) throw new Error("GitHub could not run this search. Try fewer filters.");
      throw new Error("GitHub search is temporarily unavailable.");
    }
    const data = await response.json();
    if (!Array.isArray(data.items) || data.incomplete_results) {
      throw new Error("GitHub returned incomplete results. Please try again.");
    }
    rawCount = data.items.length;
    rawTotalCount = Number(data.total_count ?? rawCount);
    rawItems = await enrichClientIssuesWithRepoMeta(data.items, minStarsInt, await trusted, signal);
  }

  const hasResolvedStars = rawItems.some((item) => typeof item.repo_stars === "number");
  const filteredIssues = filterStaleIssues(rawItems, {
    minStars: minStarsInt,
    requireKnownStars: minStarsInt > 0 && hasResolvedStars,
  });

  return {
    items: filteredIssues,
    stale,
    rawCount,
    cappedTotal: Math.min(rawTotalCount, 1000),
    page: pageParam,
  };
};

const ExplorePage = () => {
  const { user, loading } = useAuth();
  const { pathname, search } = useLocation();
  const { cleanSearch, destination } = resolveExploreReturn(search);

  // Peek during render so the unfiltered results never mount during OAuth
  // restoration. Clear only on commit, including under StrictMode replays.
  useEffect(() => {
    if (!loading && user && destination) clearPostLoginRedirect();
  }, [loading, user, destination]);

  if (loading) return null;
  if (!user) {
    const login = cleanSearch ? "/login?next=" + encodeURIComponent(pathname + cleanSearch) : "/login";
    return <Navigate to={login} replace />;
  }
  if (destination) return <Navigate to={destination} replace />;
  if (cleanSearch !== search) return <Navigate to={pathname + cleanSearch} replace />;
  const target = parseIssueTarget(search);
  if (target) return <IssueDetailPage key={target.url} target={target} userId={user.id} />;
  return <ExploreResults key={user.id} user={user} />;
};

const ExploreResults = ({ user }) => {
  const userId = user.id;
  const cachedExploreSessionState = lastSession.userId === userId ? lastSession : defaultSession;
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();

  // Warm up the GSoC tab's code and org list once the page is idle, so switching to it is instant.
  useEffect(() => {
    if (!GSOC_LIVE) return undefined;
    if (window.requestIdleCallback) {
      const id = window.requestIdleCallback(preloadGsoc, { timeout: 4000 });
      return () => window.cancelIdleCallback(id);
    }
    const id = setTimeout(preloadGsoc, 2000);
    return () => clearTimeout(id);
  }, []);

  const urlIntent = useMemo(() => {
    const params = new URLSearchParams(location.search);
    const rawRepo = (params.get("repo") || "").trim();
    const repo = /^[\w.-]+\/[\w.-]+$/.test(rawRepo) ? rawRepo : "";
    const prior = lastSession.userId === userId ? lastSession.filters : DEFAULT_EXPLORE_FILTERS;
    const linkFilters = exploreLinkFilters(params, repo, DEFAULT_EXPLORE_FILTERS, prior);
    const issueNum = parseInt(params.get("issue") || "", 10);
    const pinnedIssue = Number.isFinite(issueNum) && issueNum > 0 ? issueNum : null;
    const tabParam = params.get("tab");
    const tab =
      tabParam && EXPLORE_TABS.includes(tabParam)
        ? tabParam
        : null;
    const addProject = params.get("addProject") === "1";
    return { repo, linkFilters, pinnedIssue, tab, addProject };
  }, [location.search, userId]);

  useEffect(() => {
    document.title = urlIntent.repo
      ? `${urlIntent.repo} — Open Issues | FirstIssue.dev`
      : "Explore Beginner-Friendly Open Source Issues | FirstIssue.dev";
    const metaDesc = document.querySelector('meta[name="description"]');
    if (metaDesc) {
      metaDesc.setAttribute(
        "content",
        urlIntent.repo
          ? `Explore open beginner-friendly GitHub issues, Contribution Kits, and setup commands for ${urlIntent.repo} on FirstIssue.dev.`
          : "Find open source issues labeled good first issue and help wanted. Filter by language and stars to start contributing today."
      );
    }
  }, [urlIntent.repo]);

  const [selectedTab, setSelectedTab] = useState(() =>
    urlIntent.linkFilters
      ? "all"
      : urlIntent.tab ||
        (EXPLORE_TABS.includes(cachedExploreSessionState.selectedTab)
          ? cachedExploreSessionState.selectedTab
          : "all")
  );
  const [addProjectOpen, setAddProjectOpen] = useState(() => urlIntent.addProject);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [orgSearchQuery, setOrgSearchQuery] = useState("");

  const [filters, updateFilters] = useState(() => urlIntent.linkFilters ?? cachedExploreSessionState.filters);
  const intentRequest = useRef(null);
  const [parsingIntent, setParsingIntent] = useState(false);
  const cancelIntent = React.useCallback(() => {
    intentRequest.current?.abort();
    intentRequest.current = null;
    setParsingIntent(false);
  }, []);
  const setFilters = React.useCallback((next) => {
    cancelIntent();
    updateFilters(next);
  }, [cancelIntent]);
  useEffect(() => () => intentRequest.current?.abort(), []);
  const [debouncedInput, setDebouncedInput] = useState(() => ({
    keywords: filters.keywords,
    minStars: filters.minStars,
  }));

  const [searchDraft, setSearchDraft] = useState(() =>
    urlIntent.linkFilters?.keywords ?? cachedExploreSessionState.searchDraft
  );

  useEffect(() => {
    if (urlIntent.tab) {
      setSelectedTab(urlIntent.tab);
    }
    if (urlIntent.addProject) {
      setAddProjectOpen(true);
    }

    if (urlIntent.linkFilters) {
      const { keywords, minStars } = urlIntent.linkFilters;
      setSelectedTab("all");
      setSearchDraft(keywords);
      setFilters(urlIntent.linkFilters);
      setDebouncedInput({ keywords, minStars });
      setActivePresetId(null);
      setNlSummary("");
    }
  }, [urlIntent, setFilters]);
  const [activePresetId, setActivePresetId] = useState(
    () => cachedExploreSessionState.activePresetId
  );
  const [nlSummary, setNlSummary] = useState(() => cachedExploreSessionState.nlSummary);

  const [lastDismissed, setLastDismissed] = useState(null);

  const [similarSource, setSimilarSource] = useState(null);
  const [similarIssues, setSimilarIssues] = useState([]);
  const [loadingSimilar, setLoadingSimilar] = useState(false);

  const [sortDropdownOpen, setSortDropdownOpen] = useState(false);
  const sortDropdownRef = useRef(null);
  const searchInputRef = useRef(null);

  // Sync session state so navigating to another sidebar page and returning restores exact context
  useEffect(() => {
    lastSession = {
      userId,
      selectedTab,
      filters,
      searchDraft,
      activePresetId,
      nlSummary,
    };
  }, [userId, selectedTab, filters, searchDraft, activePresetId, nlSummary]);

  // Only debounce continuous inputs (typing keywords or dragging minStars); skip on mount & tab return
  useEffect(() => {
    if (
      debouncedInput.keywords === filters.keywords &&
      debouncedInput.minStars === filters.minStars
    ) {
      return undefined;
    }
    const timer = setTimeout(() => {
      setDebouncedInput({
        keywords: filters.keywords,
        minStars: filters.minStars,
      });
    }, 400);
    return () => clearTimeout(timer);
  }, [filters.keywords, filters.minStars, debouncedInput.keywords, debouncedInput.minStars]);

  const needsIssues = ["all", "trending", "smart", GSOC_TAB_ID].includes(selectedTab);
  // Cached user affinity & dismissed URLs (keyed on userId, never refetches on tab focus)
  const { data: affinityData } = useQuery({
    queryKey: ["explore", "affinity", userId],
    enabled: needsIssues,
    queryFn: () => fetchUserAffinitySignals(userId,
      queryClient.fetchQuery(bookmarkQuery(userId)).then(data => ({ data }))),
    staleTime: EXPLORE_STALE_TIME,
    gcTime: EXPLORE_GC_TIME,
    refetchOnWindowFocus: false,
  });

  const affinityProfile = affinityData?.affinityProfile ?? null;
  const dismissedUrls = useMemo(() => new Set(affinityData?.dismissedUrls || []), [affinityData]);

  // Keyboard shortcut Cmd/Ctrl + K focuses search input
  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (sortDropdownRef.current && !sortDropdownRef.current.contains(event.target)) {
        setSortDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const { data: trustedRepos = [], isLoading: loadingTrustedRepos } = useQuery({
    ...trustedRepoQuery,
    enabled: selectedTab === "trusted",
    placeholderData: keepPreviousData,
    refetchOnWindowFocus: false,
  });

  // Community Submitted Projects (Supabase approved + PR registry fallback)
  const { data: communityProjects = [], isLoading: loadingCommunityProjects } = useQuery({
    enabled: selectedTab === "community" || selectedTab === "trusted",
    queryKey: ["explore", "community_projects"],
    queryFn: async () => {
      const normalizedPr = (Array.isArray(prCommunityProjects) ? prCommunityProjects : []).map((p) => {
        const [owner = "", repoName = ""] = String(p.repo || "").split("/");
        return {
          id: `pr-${p.repo}`,
          repo_full_name: p.repo,
          owner,
          repo_name: repoName,
          html_url: `https://github.com/${p.repo}`,
          description: p.description || "",
          language: p.language || "",
          category: p.category || "DevTools",
          stars: null,
          good_first_issue_count: null,
          source: "pr",
        };
      });

      const { data, error } = await supabase
        .from("community_projects")
        .select("id, repo_full_name, html_url, description, language, category, stars, good_first_issue_count")
        .eq("status", "approved")
        .order("stars", { ascending: false })
        .limit(100);

      if (error || !Array.isArray(data)) {
        return normalizedPr;
      }

      const seen = new Set(data.map((d) => String(d.repo_full_name || "").toLowerCase()));
      return [...data, ...normalizedPr.filter((p) => !seen.has(String(p.repo_full_name || "").toLowerCase()))];
    },
    staleTime: EXPLORE_STALE_TIME,
    gcTime: EXPLORE_GC_TIME,
    placeholderData: keepPreviousData,
    refetchOnWindowFocus: false,
  });

  // Startup Orgs via TanStack Query (.limit(200) for newly added + weekly discovered startups)
  const { data: startupOrgs = [], isLoading: loadingStartupOrgs } = useQuery({
    queryKey: ["explore", "startup_orgs"],
    enabled: selectedTab === "startups",
    queryFn: async () => {
      const { data, error } = await supabase
        .from("startup_orgs")
        .select("id, github_name, github_url, display_name, category, description, stars, country, website, founded_year")
        .eq("is_active", true)
        .eq("is_startup", true)
        .order("stars", { ascending: false })
        .limit(200);
      if (error) throw error;
      return data || [];
    },
    staleTime: EXPLORE_STALE_TIME,
    gcTime: EXPLORE_GC_TIME,
    placeholderData: keepPreviousData,
    refetchOnWindowFocus: false,
  });

  const issueTabMode = selectedTab === "trending" ? "trending" : "all";
  const isIssueTabActive = selectedTab === "all" || selectedTab === "trending";
  const sortedLabelsKey = useMemo(
    () => [...filters.labels].sort().join("|"),
    [filters.labels]
  );
  const effectiveKeywords = debouncedInput.keywords.trim();
  const effectiveMinStarsInt = Math.max(0, parseInt(debouncedInput.minStars, 10) || 0);

  // Paginated Explore Issues via TanStack useInfiniteQuery
  const {
    data: issuesInfiniteData,
    isLoading: loading,
    isFetching: isIssuesFetching,
    isPlaceholderData: isIssuesPlaceholder,
    isFetchingNextPage: loadingMore,
    error: liveError,
    isFetchNextPageError,
    refetch: retryLive,
    hasNextPage,
    fetchNextPage,
  } = useInfiniteQuery({
    queryKey: [
      "explore",
      "issues",
      userId,
      {
        mode: issueTabMode,
        language: filters.language,
        labelsKey: sortedLabelsKey,
        keywords: effectiveKeywords,
        sort: filters.sort,
        minStars: effectiveMinStarsInt,
      },
    ],
    queryFn: ({ pageParam, signal }) =>
      fetchExploreIssuesPage({
        signal,
        pageParam,
        labels: filters.labels,
        language: filters.language,
        keywords: effectiveKeywords,
        sort: filters.sort,
        minStarsInt: effectiveMinStarsInt,
        isTrending: issueTabMode === "trending",
        getTrustedRepos: () => queryClient.fetchQuery(trustedRepoQuery),
      }),
    initialPageParam: 1,
    retry: false,
    getNextPageParam: (lastPage) => {
      const more = lastPage.rawCount === 30 && lastPage.page * 30 < lastPage.cappedTotal;
      return more ? lastPage.page + 1 : undefined;
    },
    enabled: Boolean(userId) && isIssueTabActive,
    staleTime: query => query.state.data?.pages.some(page => page.stale) ? 30_000 : EXPLORE_STALE_TIME,
    gcTime: EXPLORE_GC_TIME,
    placeholderData: keepPreviousData,
    refetchOnWindowFocus: false,
  });

  // Indexed community issues stored in public.indexed_issues (per-repo diverse via Postgres RPC)
  const {
    data: indexedCommunityIssues = [],
    isFetching: fetchingCommunity,
    error: communityError,
    refetch: retryCommunity,
  } = useQuery({
    queryKey: [
      "explore",
      "indexed_community_issues",
      urlIntent.repo,
      filters.language,
      debouncedInput.keywords,
      debouncedInput.minStars,
      filters.labels.join("|"),
    ],
    queryFn: async () => {
        const minStarsInt = Math.max(0, parseInt(String(debouncedInput.minStars || 0), 10) || 0);
        const kw = String(debouncedInput.keywords || "").trim().toLowerCase();
        const repoFromKw = kw.match(/^repo:([\w.-]+\/[\w.-]+)/i)?.[1] || "";
        const scopedRepo = urlIntent.repo || repoFromKw || null;

        let rows = null;
        let usedDiverseRpc = false;

        // 1. Prefer Postgres ROW_NUMBER() window RPC for fair round-robin distribution across repos (no issues cut)
        const { data: rpcData, error: rpcError } = await supabase.rpc(
          "get_diverse_community_issues",
          {
            p_language: filters.language || null,
            p_min_stars: minStarsInt,
            p_repo: scopedRepo,
            p_limit: 200,
            p_offset: 0,
          }
        );

        if (!rpcError && Array.isArray(rpcData)) {
          rows = rpcData;
          usedDiverseRpc = true;
        } else {
          // 2. Graceful pre-migration fallback: query indexed_issues & round-robin client-side without cutting issues
          let query = supabase
            .from("indexed_issues")
            .select("*")
            .eq("is_open", true)
            .eq("source_type", "community")
            .order("updated_at_upstream", { ascending: false })
            .limit(200);

          if (scopedRepo) {
            query = query.ilike("repo_full_name", scopedRepo);
          }
          if (filters.language) {
            query = query.ilike("language", filters.language);
          }
          if (minStarsInt > 0) {
            query = query.gte("repo_stars", minStarsInt);
          }

          const { data, error } = await query;
          if (error || !Array.isArray(data)) throw new Error("Community issues are temporarily unavailable.");
          rows = data;
        }

        const requiredLabels = (filters.labels || []).map((l) => String(l).toLowerCase());
        const isDefaultGoodFirstOnly =
          requiredLabels.length === 1 && requiredLabels[0] === "good first issue";

        const mapped = rows
          .map((row) => ({
            id: `indexed-${row.id}`,
            number: row.issue_number,
            title: row.title,
            body: row.body || "",
            html_url: row.issue_url,
            repo_full_name: row.repo_full_name,
            repository_url: `https://api.github.com/repos/${row.repo_full_name}`,
            labels: Array.isArray(row.labels) ? row.labels : [],
            comments: Number(row.comments_count) || 0,
            created_at: row.created_at_upstream,
            updated_at: row.updated_at_upstream,
            author_association: row.author_association || "NONE",
            reactions: { total_count: Number(row.reactions_count) || 0 },
            user: {
              login: row.author_login || row.repo_full_name?.split("/")[0] || "maintainer",
              avatar_url:
                row.author_avatar_url ||
                `https://github.com/${row.repo_full_name?.split("/")[0] || "github"}.png?size=64`,
            },
            repo_stars: typeof row.repo_stars === "number" ? row.repo_stars : null,
            repo_pushed_at: row.repo_pushed_at || null,
            repo_archived: false,
            _from_community_index: true,
          }))
          .filter((item) => {
            if (kw && !matchesIndexedKeywords(item, kw)) return false;
            // On the default Explore view, include all vetted community issues (including
            // bug/docs/enhancement or unlabeled issues from community repos). Only apply
            // strict label filtering when the user explicitly changes label filters.
            if (requiredLabels.length > 0 && !isDefaultGoodFirstOnly) {
              const itemLabels = (item.labels || []).map((l) =>
                String(typeof l === "string" ? l : l?.name || "").toLowerCase()
              );
              const matchesAny = requiredLabels.some((req) => {
                if (req === "documentation") {
                  return itemLabels.some((il) => il.includes("doc"));
                }
                if (req === "beginner friendly") {
                  return itemLabels.some((il) => il.includes("beginner") || il.includes("starter") || il.includes("easy"));
                }
                return itemLabels.includes(req);
              });
              if (!matchesAny) return false;
            }
            return true;
          });

        if (scopedRepo || usedDiverseRpc) {
          return mapped;
        }
        return diversifyByRepo(mapped);
    },
    enabled: selectedTab === "all",
    retry: false,
    staleTime: EXPLORE_STALE_TIME,
    gcTime: EXPLORE_GC_TIME,
    placeholderData: keepPreviousData,
    refetchOnWindowFocus: false,
  });

  const issues = useMemo(() => {
    const pages = issuesInfiniteData?.pages || [];
    const liveItems = [];
    for (const page of pages) {
      for (const item of page.items || []) {
        liveItems.push(item);
      }
    }

    const communityItems =
      selectedTab === "all" && indexedCommunityIssues.length > 0
        ? indexedCommunityIssues
        : [];

    // Show ALL round-robin community issues first (founders submitted these repos to find contributors),
    // then show live GitHub issues after community issues end.
    const merged = mergeCommunityFirst(communityItems, liveItems);

    if (merged.length === 0) return [];
    const sorted = applyUserAffinity(
      enrichAndSortIssues(merged, filters.sort),
      filters.sort,
      affinityProfile
    );

    if (urlIntent.pinnedIssue) {
      const idx = sorted.findIndex((item) => Number(item.number) === urlIntent.pinnedIssue);
      if (idx > 0) {
        const [pinned] = sorted.splice(idx, 1);
        return [pinned, ...sorted];
      }
    }
    return sorted;
  }, [
    issuesInfiniteData,
    indexedCommunityIssues,
    selectedTab,
    filters.sort,
    affinityProfile,
    urlIntent.pinnedIssue,
  ]);

  const visibleIssues = useMemo(
    () => issues.filter((issue) => !dismissedUrls.has(issue.html_url)),
    [issues, dismissedUrls]
  );

  const totalCount = issuesInfiniteData?.pages?.[0]?.cappedTotal ?? 0;
  const coolingDown = useSearchCooldown(liveError);
  const hasMore = Boolean(hasNextPage) && !coolingDown;
  const indexFailed = selectedTab === "all" && communityError;
  const searching = isIssuesFetching || (selectedTab === "all" && fetchingCommunity);
  const retrySearch = () => {
    if (liveError && !coolingDown) {
      if (isFetchNextPageError) fetchNextPage();
      else retryLive();
    }
    if (indexFailed) retryCommunity();
  };

  const loadMore = () => {
    if (!coolingDown && !loadingMore && hasNextPage) {
      fetchNextPage();
    }
  };

  const handleClearFilters = () => {
    setSearchDraft("");
    setActivePresetId(null);
    setNlSummary("");
    setDebouncedInput({
      keywords: DEFAULT_EXPLORE_FILTERS.keywords,
      minStars: DEFAULT_EXPLORE_FILTERS.minStars,
    });
    setFilters(DEFAULT_EXPLORE_FILTERS);
    if (location.search) {
      navigate("/explore", { replace: true });
    }
  };

  const handleSearchInputChange = (val) => {
    setSearchDraft(val);
    setActivePresetId(null);
    if (!looksLikeNaturalLanguage(val)) {
      setNlSummary("");
      setFilters((prev) => ({ ...prev, keywords: val }));
    } else {
      cancelIntent();
    }
  };

  const handleNaturalSearchSubmit = async (e) => {
    if (e?.preventDefault) e.preventDefault();
    const raw = searchDraft.trim();
    if (!raw) {
      setNlSummary("");
      setDebouncedInput((prev) => ({ ...prev, keywords: "" }));
      setFilters((prev) => ({ ...prev, keywords: "" }));
      return;
    }

    if (!looksLikeNaturalLanguage(raw)) {
      setNlSummary("");
      setDebouncedInput((prev) => ({ ...prev, keywords: raw }));
      setFilters((prev) => ({ ...prev, keywords: raw }));
      return;
    }

    const localParsed = parseNaturalLanguageQuery(raw, filters);
    setActivePresetId(localParsed.presetId || null);
    setNlSummary(localParsed.summary || "");
    setDebouncedInput({
      keywords: localParsed.filters.keywords,
      minStars: localParsed.filters.minStars,
    });
    setFilters(localParsed.filters);

    // Optional AI enhancement if server Edge Function supports parseNaturalQuery
    if (localParsed.matchedTokens.length <= 1) {
      const request = new AbortController();
      intentRequest.current = request;
      setParsingIntent(true);
      try {
        const { data, error } = await supabase.functions.invoke("github-data", {
          signal: request.signal,
          body: { action: "parseNaturalQuery", query: raw },
        });
        if (!request.signal.aborted && !error && data && !data.fallback && !data.error) {
          const next = refineSearchFilters(localParsed.filters, data);
          setNlSummary(typeof data.summary === "string" && data.summary.trim() || localParsed.summary);
          updateFilters(next);
          setDebouncedInput({ keywords: next.keywords, minStars: next.minStars });
        }
      } catch {
        // Keep fast deterministic parse result silently
      } finally {
        if (intentRequest.current === request) {
          intentRequest.current = null;
          setParsingIntent(false);
        }
      }
    }
  };

  const handleTogglePreset = (preset) => {
    if (
      selectedTab === "trusted" ||
      selectedTab === "startups" ||
      selectedTab === "smart" ||
      selectedTab === GSOC_TAB_ID
    ) {
      setSelectedTab("all");
    }

    if (activePresetId === preset.id) {
      setActivePresetId(null);
      setSearchDraft("");
      setNlSummary("");
      setDebouncedInput((prev) => ({ ...prev, keywords: "" }));
      setFilters((prev) => ({
        ...prev,
        labels: ["good first issue"],
        keywords: "",
        sort: "best",
      }));
      return;
    }

    setActivePresetId(preset.id);
    setNlSummary(`Preset: ${preset.label}`);
    setSearchDraft(preset.keywords || "");
    setDebouncedInput((prev) => ({
      keywords: preset.keywords || "",
      minStars: preset.minStars ?? prev.minStars,
    }));
    setFilters((prev) => ({
      ...prev,
      labels: preset.labels,
      keywords: preset.keywords,
      sort: preset.sort || "best",
      minStars: preset.minStars ?? prev.minStars,
    }));
  };

  const syncAffinityCache = (updatedSet) => {
    queryClient.setQueryData(["explore", "affinity", userId], prev => ({
      affinityProfile: prev?.affinityProfile ? { ...prev.affinityProfile, dismissedUrls: updatedSet } : null,
      dismissedUrls: updatedSet,
    }));
  };

  const handleDismissIssue = async (issue) => {
    const issueUrl = issue.html_url || issue.url;
    const optimisticSet = new Set(dismissedUrls);
    optimisticSet.add(issueUrl);
    syncAffinityCache(optimisticSet);
    setLastDismissed({ url: issueUrl, title: issue.title });

    await recordDismissal({
      userId,
      issue,
      language: issue.language || filters.language || null,
    });
  };

  const handleUndoDismissal = async () => {
    if (!lastDismissed?.url) return;
    const targetUrl = lastDismissed.url;
    setLastDismissed(null);

    const optimisticSet = new Set(dismissedUrls);
    optimisticSet.delete(targetUrl);
    syncAffinityCache(optimisticSet);

    await undoDismissal({
      userId,
      issueUrl: targetUrl,
    });
  };

  const handleResetDismissals = async () => {
    setLastDismissed(null);
    syncAffinityCache(new Set());

    await clearAllDismissals({ userId });
  };

  const handleOpenSimilar = async (sourceIssue) => {
    setSimilarSource(sourceIssue);
    setLoadingSimilar(true);

    const sourceRepo = sourceIssue.repository_url?.split("/").slice(-2).join("/") || "";
    const sourceReadiness = sourceIssue._readiness || scoreIssueReadiness(sourceIssue);
    const taskType = sourceReadiness.taskType;
    const sourceLabels = (sourceIssue.labels || []).map((l) => l.name?.toLowerCase()).filter(Boolean);

    const localSimilar = issues
      .filter((candidate) => {
        if (!candidate || candidate.id === sourceIssue.id) return false;
        if (dismissedUrls.has(candidate.html_url)) return false;
        const cRepo = candidate.repository_url?.split("/").slice(-2).join("/") || "";
        const cType = (candidate._readiness || scoreIssueReadiness(candidate)).taskType;
        const cLabels = (candidate.labels || []).map((l) => l.name?.toLowerCase());
        return (
          cRepo === sourceRepo ||
          (taskType && cType === taskType) ||
          cLabels.some((l) => sourceLabels.includes(l))
        );
      })
      .slice(0, 4);

    setSimilarIssues(localSimilar);

    try {
      const taskKeywords =
        taskType === "Docs"
          ? "documentation readme"
          : taskType === "Tests"
            ? "test coverage"
            : taskType === "UI"
              ? "ui css layout"
              : taskType === "Bug fix"
                ? "bug fix"
                : "";

      const { items: remoteItems } = await fetchExploreIssuesPage({
        labels: ["good first issue", "help wanted"],
        language: filters.language || "",
        keywords: taskKeywords,
        sort: "updated",
        minStarsInt: 0,
        isTrending: false,
      });

      if (remoteItems.length) {
        const combined = [...localSimilar];
        const seenIds = new Set([sourceIssue.id, ...combined.map((i) => i.id)]);

        for (const item of remoteItems) {
          if (seenIds.has(item.id) || dismissedUrls.has(item.html_url)) continue;
          seenIds.add(item.id);
          combined.push(item);
        }

        const enriched = enrichAndSortIssues(combined, "best").slice(0, 4);
        setSimilarIssues(enriched);
      }
    } catch {
      // Keep local similar matches if remote lookup fails
    } finally {
      setLoadingSimilar(false);
    }
  };

  // Shared TanStack Query bookmarks cache (no redundant Supabase fetch on tab/filter switch)
  const { data: userBookmarks = [] } = useBookmarks(userId, needsIssues);
  const bookmarkedIssues = useMemo(
    () => new Set(userBookmarks.map((b) => b.issue_url).filter(Boolean)),
    [userBookmarks]
  );

  const addBookmarkMutation = useAddBookmark(userId);
  const removeBookmarkMutation = useRemoveBookmark(userId);

  const handleBookmark = async (issue) => {
    if (!userId) {
      navigate("/login");
      return;
    }
    const isBookmarked = bookmarkedIssues.has(issue.html_url);
    try {
      if (isBookmarked) {
        const cachedBookmarks = queryClient.getQueryData(bookmarkKeys.all(userId)) || [];
        const bookmark = cachedBookmarks.find((b) => b.issue_url === issue.html_url);
        if (bookmark && !String(bookmark.id).startsWith("temp-")) {
          await removeBookmarkMutation.mutateAsync(bookmark.id);
        } else {
          await supabase
            .from("bookmarks")
            .delete()
            .eq("user_id", userId)
            .eq("issue_url", issue.html_url);
          queryClient.invalidateQueries({ queryKey: bookmarkKeys.all(userId) });
        }
      } else {
        const detectedLanguage =
          filters.language ||
          issue.labels
            ?.find((l) =>
              LANGUAGES.some((lang) => lang.name.toLowerCase() === l.name?.toLowerCase())
            )
            ?.name?.toLowerCase() ||
          "unknown";

        await addBookmarkMutation.mutateAsync({
          title: issue.title,
          issue_url: issue.html_url,
          repo_name: issue.repository_url.split("/").slice(-2).join("/"),
          language: detectedLanguage,
          status: "saved",
        });
        recordPositiveSignal({
          userId,
          issue,
          feedback: "bookmarked",
          language: detectedLanguage,
        });
      }
    } catch (error) {
      console.error("Error managing bookmark:", error);
    }
  };

  const FilterControls = () => (
    <div className="space-y-6">
      {/* Languages */}
      <div>
        <p className="text-[11px] font-mono font-semibold text-muted uppercase tracking-wider mb-3 select-none">
          Languages
        </p>
        <div className="flex flex-wrap gap-1.5">
          {LANGUAGES.map((lang) => {
            const isSelected = filters.language === lang.name.toLowerCase();
            return (
              <button
                key={lang.name}
                type="button"
                aria-pressed={isSelected}
                onClick={() =>
                  setFilters((prev) => ({
                    ...prev,
                    language:
                      prev.language === lang.name.toLowerCase()
                        ? ""
                        : lang.name.toLowerCase(),
                  }))
                }
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-[10px] border text-xs font-medium transition-colors cursor-pointer ${
                  isSelected
                    ? "bg-tint border-action/60 text-action"
                    : "bg-surface border-hairline text-subtle hover:border-edge hover:text-ink"
                }`}
              >
                <span
                  className="w-1.5 h-1.5 rounded-full shrink-0"
                  style={{ backgroundColor: lang.dot }}
                  aria-hidden="true"
                />
                {lang.name}
              </button>
            );
          })}
        </div>
      </div>

      {/* Labels */}
      <div>
        <p className="text-[11px] font-mono font-semibold text-muted uppercase tracking-wider mb-3 select-none">
          Labels
        </p>
        <div className="space-y-2">
          {LABEL_OPTIONS.map((opt) => {
            const checked = filters.labels.includes(opt.id);
            const inputId = `explore-label-${opt.id.replace(/\s+/g, "-")}`;
            return (
              <label
                key={opt.id}
                htmlFor={inputId}
                className="flex items-center gap-2.5 text-xs text-subtle cursor-pointer hover:text-ink select-none py-0.5"
              >
                <input
                  id={inputId}
                  type="checkbox"
                  className="sr-only"
                  checked={checked}
                  onChange={() => {
                    setFilters((prev) => ({
                      ...prev,
                      labels: prev.labels.includes(opt.id)
                        ? prev.labels.filter((l) => l !== opt.id)
                        : [...prev.labels, opt.id],
                    }));
                  }}
                />
                <span
                  aria-hidden="true"
                  className={`w-4 h-4 rounded-[10px] border flex items-center justify-center transition-colors shrink-0 ${
                    checked
                      ? "border-action bg-action/15"
                      : "border-line bg-well"
                  }`}
                >
                  {checked && <span className="w-2 h-2 rounded-[5px] bg-action" />}
                </span>
                <span>{opt.label}</span>
              </label>
            );
          })}
        </div>
      </div>

      {/* Min Stars Slider */}
      <div>
        <div className="flex justify-between items-center mb-2.5">
          <label
            htmlFor="explore-min-stars"
            className="text-[11px] font-mono font-semibold text-muted uppercase tracking-wider select-none"
          >
            Min Stars
          </label>
          <span className="text-xs font-semibold text-ink font-mono tabular-nums">
            {parseInt(filters.minStars, 10) >= 10000
              ? "10k+"
              : parseInt(filters.minStars, 10).toLocaleString()}
          </span>
        </div>
        <input
          id="explore-min-stars"
          type="range"
          min="0"
          max="10000"
          step="100"
          value={filters.minStars}
          onChange={(e) => setFilters((prev) => ({ ...prev, minStars: e.target.value }))}
          className="w-full h-1.5 bg-hairline rounded-[10px] appearance-none cursor-pointer accent-action"
        />
        <div className="flex justify-between text-[11px] font-mono text-muted mt-1.5 tabular-nums">
          <span>0</span>
          <span>10k+</span>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex bg-paper min-h-screen text-ink font-sans">
      <AppSidebar>
        <div className="mt-4">
          <FilterControls />
        </div>
      </AppSidebar>

      {/* Main Workspace */}
      <main className="flex-1 min-w-0 pb-20 lg:pb-0">
        {/* Sticky Top Header */}
        <header className="h-16 border-b border-hairline bg-paper/95 backdrop-blur-sm sticky top-0 z-20 flex items-center justify-between px-4 sm:px-6 gap-3">
          <form onSubmit={handleNaturalSearchSubmit} className="flex flex-1 items-center max-w-xl relative">
            <Search className="absolute left-3 w-4 h-4 text-muted" />
            <input
              ref={searchInputRef}
              type="text"
              aria-label="Search repositories, issues or describe what you want to fix"
              placeholder="Try 'small React UI bug' or search repos, issues..."
              className={`w-full bg-surface border border-line rounded-[10px] py-2 pl-9 text-xs text-ink focus:outline-none focus:border-action transition-colors placeholder:text-muted ${
                looksLikeNaturalLanguage(searchDraft) ? "pr-28" : "pr-14"
              }`}
              value={searchDraft}
              onChange={(e) => handleSearchInputChange(e.target.value)}
            />
            {looksLikeNaturalLanguage(searchDraft) ? (
              <button
                type="submit"
                disabled={parsingIntent}
                className="absolute right-2 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[10px] bg-action hover:bg-action-hover text-on-action text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60"
              >
                {parsingIntent ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <Wand2 className="w-3 h-3" />
                )}
                {parsingIntent ? "Parsing" : "Apply intent"}
              </button>
            ) : (
              <div className="absolute right-2.5 hidden sm:flex items-center gap-0.5 border border-line bg-well rounded-[10px] px-1.5 py-0.5 select-none pointer-events-none">
                <Command className="w-2.5 h-2.5 text-muted" />
                <span className="text-[11px] text-muted font-mono">K</span>
              </div>
            )}
          </form>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileFiltersOpen(!mobileFiltersOpen)}
              className="lg:hidden inline-flex items-center gap-1.5 px-3 py-2 bg-surface border border-line rounded-[10px] text-xs font-medium text-ink hover:border-edge cursor-pointer min-h-[40px]"
              aria-expanded={mobileFiltersOpen}
              aria-label="Toggle issue filters"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-action" />
              <span>Filters</span>
            </button>

            <div className="flex items-center gap-3 pl-3 border-l border-hairline">
              <div className="text-right hidden sm:block">
                <p className="text-xs font-medium text-ink leading-tight">
                  {user ? user.user_metadata?.full_name || "Contributor" : "Guest"}
                </p>
              </div>
              <div className="w-8 h-8 rounded-[10px] border border-line bg-surface overflow-hidden flex items-center justify-center shrink-0">
                <img
                  src={
                    user?.user_metadata?.avatar_url ||
                    `https://ui-avatars.com/api/?name=${user?.email || "Guest"}`
                  }
                  alt="Avatar"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
          </div>
        </header>

        {/* Mobile / Tablet Collapsible Filter Drawer */}
        {mobileFiltersOpen && (
          <div className="lg:hidden border-b border-line bg-surface p-4 sm:p-6">
            <div className="flex items-center justify-between mb-4">
              <span className="text-xs font-mono font-semibold uppercase tracking-wider text-ink">
                Filter Dispatch Queue
              </span>
              <button
                type="button"
                onClick={() => setMobileFiltersOpen(false)}
                aria-label="Close filters"
                className="p-1.5 text-muted hover:text-ink bg-well border border-hairline rounded-[10px]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <FilterControls />
          </div>
        )}

        {/* Content Body */}
        <div className="p-4 sm:p-6 lg:p-8">
          <div className="mb-5 flex flex-col gap-4">
            <Panorama>
              <h1>Explore issues</h1>
              <p>Find a project that fits your skills and interests.</p>
            </Panorama>
            {selectedTab !== "trusted" &&
              selectedTab !== "smart" &&
              selectedTab !== "startups" &&
              selectedTab !== GSOC_TAB_ID &&
              totalCount > 0 && (
                <span className="text-xs font-mono text-muted tabular-nums inline-flex items-center gap-1.5">
                  {isIssuesFetching && !loadingMore && visibleIssues.length > 0 && (
                    <Loader2 className="w-3 h-3 animate-spin text-action" />
                  )}
                  <span>{totalCount.toLocaleString()} matching issues</span>
                </span>
              )}
          </div>

          {(selectedTab === "all" || selectedTab === "trending") && (
            <div className="mb-5 space-y-2.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs font-mono text-muted mr-1 select-none">
                  Quick intents:
                </span>
                {EXPLORE_PRESETS.map((preset) => {
                  const active = activePresetId === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => handleTogglePreset(preset)}
                      title={preset.description}
                      className={`px-2.5 py-1 rounded-[10px] border text-xs font-medium transition-colors cursor-pointer ${
                        active
                          ? "bg-action/12 border-action/60 text-action"
                          : "bg-surface border-hairline text-subtle hover:border-edge hover:text-ink"
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>

              {(urlIntent.repo || nlSummary || lastDismissed || dismissedUrls.size > 0) && (
                <div className="flex flex-wrap items-center gap-2">
                  {urlIntent.repo && (
                    <span className="inline-flex items-center gap-2 px-2.5 py-1 rounded-[10px] bg-surface border border-action/45 text-xs font-mono text-ink">
                      <span className="text-action">Repo:</span>
                      <span>{urlIntent.repo}</span>
                      {urlIntent.pinnedIssue && (
                        <span className="text-positive">#{urlIntent.pinnedIssue}</span>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setSearchDraft("");
                          setFilters(DEFAULT_EXPLORE_FILTERS);
                          setDebouncedInput({
                            keywords: DEFAULT_EXPLORE_FILTERS.keywords,
                            minStars: DEFAULT_EXPLORE_FILTERS.minStars,
                          });
                          navigate("/explore", { replace: true });
                        }}
                        className="ml-1 inline-flex items-center gap-1 text-muted hover:text-ink cursor-pointer"
                        aria-label="Show all repositories"
                      >
                        <span>Show all</span>
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  )}
                  {nlSummary && (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[10px] bg-surface border border-action/35 text-xs text-ink">
                      <Wand2 className="w-3 h-3 text-action shrink-0" />
                      <span>{nlSummary}</span>
                      <button
                        type="button"
                        onClick={() => {
                          setNlSummary("");
                          setActivePresetId(null);
                        }}
                        aria-label="Clear interpreted summary"
                        className="ml-1 text-muted hover:text-ink cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  )}

                  {lastDismissed ? (
                    <span className="inline-flex items-center gap-2 px-2.5 py-1 rounded-[10px] bg-surface border border-line text-xs text-subtle">
                      <EyeOff className="w-3 h-3 text-muted shrink-0" />
                      <span className="max-w-[240px] truncate">
                        Hidden &ldquo;{lastDismissed.title}&rdquo;
                      </span>
                      <button
                        type="button"
                        onClick={handleUndoDismissal}
                        className="inline-flex items-center gap-1 text-action hover:underline font-medium cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        Undo
                      </button>
                    </span>
                  ) : (
                    dismissedUrls.size > 0 && (
                      <button
                        type="button"
                        onClick={handleResetDismissals}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[10px] bg-surface border border-hairline hover:border-edge text-xs text-muted hover:text-ink transition-colors cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        {dismissedUrls.size} hidden · Reset
                      </button>
                    )
                  )}
                </div>
              )}
            </div>
          )}

          {/* Tabs & Sort */}
          <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
            <div className="bg-tint p-1 rounded-xl flex flex-wrap gap-1 border border-line" role="group" aria-label="Issue sources">
              <TabButton
                label="All Issues"
                active={selectedTab === "all"}
                onClick={() => setSelectedTab("all")}
              />
              <TabButton
                label="Trending"
                active={selectedTab === "trending"}
                onClick={() => setSelectedTab("trending")}
              />
              <TabButton
                label="Trusted Repos"
                active={selectedTab === "trusted"}
                onClick={() => {
                  setSelectedTab("trusted");
                  setOrgSearchQuery("");
                }}
                icon={Shield}
              />
              <TabButton
                label="Community"
                active={selectedTab === "community"}
                onClick={() => {
                  setSelectedTab("community");
                  setOrgSearchQuery("");
                }}
                icon={Plus}
              />
              {GSOC_LIVE && (
                <TabButton
                  label={`GSoC ${GSOC_SECTION.year}`}
                  active={selectedTab === GSOC_TAB_ID}
                  onClick={() => setSelectedTab(GSOC_TAB_ID)}
                  onPrefetch={preloadGsoc}
                  icon={Award}
                />
              )}
              <TabButton
                label="Startup Orgs"
                active={selectedTab === "startups"}
                onClick={() => {
                  setSelectedTab("startups");
                  setOrgSearchQuery("");
                }}
                icon={Rocket}
              />
              <TabButton
                label="Smart Match"
                active={selectedTab === "smart"}
                onClick={() => setSelectedTab("smart")}
                icon={GitPullRequest}
                isPremium
              />
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setAddProjectOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 bg-surface hover:bg-tint border border-line hover:border-action/60 rounded-[10px] text-xs font-semibold text-ink hover:text-action transition-colors cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5 text-action" />
                <span>Add Project</span>
              </button>

            {selectedTab !== "trusted" &&
              selectedTab !== "community" &&
              selectedTab !== "smart" &&
              selectedTab !== "startups" &&
              selectedTab !== GSOC_TAB_ID && (
              <div className="flex items-center gap-2">
                <div className="relative" ref={sortDropdownRef}>
                  <button
                    type="button"
                    onClick={() => setSortDropdownOpen(!sortDropdownOpen)}
                    aria-expanded={sortDropdownOpen}
                    className="flex items-center gap-2 px-3 py-2 bg-surface border border-line rounded-[10px] text-xs font-medium text-ink hover:border-edge transition-colors cursor-pointer"
                  >
                    <span>
                      {filters.sort === "best"
                        ? "Best Readiness"
                        : filters.sort === "health"
                          ? "Repo Health"
                          : filters.sort === "created"
                            ? "Recently Created"
                            : "Recently Updated"}
                    </span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 text-muted transition-transform ${
                        sortDropdownOpen ? "rotate-180" : ""
                      }`}
                    />
                  </button>

                  {sortDropdownOpen && (
                    <div className="absolute right-0 mt-1.5 w-48 bg-tint border border-line rounded-[10px] shadow-xl z-40 p-1 space-y-0.5">
                      <button
                        type="button"
                        onClick={() => {
                          setFilters((prev) => ({ ...prev, sort: "best" }));
                          setSortDropdownOpen(false);
                        }}
                        className={`w-full text-left px-3 py-1.5 rounded-[10px] text-xs transition-colors cursor-pointer flex items-center justify-between ${
                          filters.sort === "best"
                            ? "bg-wash text-action font-medium"
                            : "text-subtle hover:bg-wash hover:text-ink"
                        }`}
                      >
                        <span>Best Readiness</span>
                        <Sparkles className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setFilters((prev) => ({ ...prev, sort: "health" }));
                          setSortDropdownOpen(false);
                        }}
                        className={`w-full text-left px-3 py-1.5 rounded-[10px] text-xs transition-colors cursor-pointer flex items-center justify-between ${
                          filters.sort === "health"
                            ? "bg-wash text-action font-medium"
                            : "text-subtle hover:bg-wash hover:text-ink"
                        }`}
                      >
                        <span>Repo Health</span>
                        <Activity className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setFilters((prev) => ({ ...prev, sort: "updated" }));
                          setSortDropdownOpen(false);
                        }}
                        className={`w-full text-left px-3 py-1.5 rounded-[10px] text-xs transition-colors cursor-pointer ${
                          filters.sort === "updated"
                            ? "bg-wash text-action font-medium"
                            : "text-subtle hover:bg-wash hover:text-ink"
                        }`}
                      >
                        Recently Updated
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setFilters((prev) => ({ ...prev, sort: "created" }));
                          setSortDropdownOpen(false);
                        }}
                        className={`w-full text-left px-3 py-1.5 rounded-[10px] text-xs transition-colors cursor-pointer ${
                          filters.sort === "created"
                            ? "bg-wash text-action font-medium"
                            : "text-subtle hover:bg-wash hover:text-ink"
                        }`}
                      >
                        Recently Created
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}
            </div>
          </div>

          {/* Tab Body */}
          {selectedTab === "smart" ? (
            <SmartMatchTab
              hiddenUrls={dismissedUrls}
              lastDismissed={lastDismissed}
              onDismiss={handleDismissIssue}
              onUndoDismissal={handleUndoDismissal}
              username={user?.user_metadata?.user_name || user?.user_metadata?.preferred_username}
              userId={user?.id}
              bookmarkedIssues={bookmarkedIssues}
              onToggleBookmark={(issue) => {
                const adaptedIssue = {
                  ...issue,
                  html_url: issue.url || issue.html_url,
                  repository_url: `https://api.github.com/repos/${issue.repo}`,
                };
                handleBookmark(adaptedIssue);
              }}
            />
          ) : selectedTab === "trusted" ? (
            <div>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-[10px] bg-surface border border-line flex items-center justify-center shrink-0">
                    <Shield className="w-5 h-5 text-positive" />
                  </div>
                  <div>
                    <h2 className="text-lg font-semibold text-ink">Trusted Repositories</h2>
                    <p className="text-xs text-subtle">
                      Maintainer-vetted repositories welcoming first pull requests
                    </p>
                  </div>
                </div>

                <div className="relative w-full sm:w-64">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted" />
                  <input
                    type="text"
                    aria-label="Filter trusted organizations"
                    placeholder="Filter by organization..."
                    value={orgSearchQuery}
                    onChange={(e) => setOrgSearchQuery(e.target.value)}
                    className="w-full bg-surface border border-line rounded-[10px] py-2 pl-9 pr-3 text-xs text-ink focus:outline-none focus:border-action transition-colors placeholder:text-muted"
                  />
                </div>
              </div>

              {loadingTrustedRepos ? (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                  {[1, 2, 3, 4, 5, 6].map((i) => (
                    <TrustedRepoSkeleton key={i} />
                  ))}
                </div>
              ) : trustedRepos.filter((repo) => {
                  if (!orgSearchQuery) return true;
                  const orgName = (repo.organization || "").toLowerCase();
                  return orgName.includes(orgSearchQuery.toLowerCase());
                }).length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                  {trustedRepos
                    .filter((repo) => {
                      if (!orgSearchQuery) return true;
                      const orgName = (repo.organization || "").toLowerCase();
                      return orgName.includes(orgSearchQuery.toLowerCase());
                    })
                    .map((repo) => (
                      <TrustedRepoCard key={repo.id} repo={repo} />
                    ))}
                </div>
              ) : (
                <div className="text-center py-16 bg-surface border border-line rounded-[10px]">
                  <Shield className="w-8 h-8 text-positive mx-auto mb-3" />
                  <h3 className="text-base font-semibold text-ink mb-1">
                    No trusted repos matching filter
                  </h3>
                  <p className="text-xs text-muted">
                    Curated repositories will appear here.
                  </p>
                </div>
              )}
              {/* Community Submitted Projects (In-App + GitHub PR Registry) */}
              {communityProjects.length > 0 && (
                <div className="mt-10 pt-8 border-t border-hairline">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
                    <div>
                      <h3 className="text-base font-semibold text-ink flex items-center gap-2">
                        Community Submitted Projects
                        <span className="px-2 py-0.5 text-[11px] font-mono bg-surface border border-line rounded-[10px] text-action tabular-nums">
                          {communityProjects.length}
                        </span>
                      </h3>
                      <p className="text-xs text-muted mt-0.5">
                        Open-source repositories added by maintainers via In-App verification or GitHub PR
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setAddProjectOpen(true)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-action hover:bg-action-hover text-on-action rounded-[10px] text-xs font-semibold transition-colors cursor-pointer self-start sm:self-auto"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add Your Project
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                    {communityProjects.map((proj) => (
                      <div
                        key={proj.id}
                        className="bg-surface border border-line hover:border-edge rounded-[10px] p-4 flex flex-col justify-between gap-3 transition-colors"
                      >
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <a
                              href={proj.html_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-sm font-semibold text-ink hover:text-action font-mono truncate transition-colors"
                            >
                              {proj.repo_full_name}
                            </a>
                            <span className="text-[10px] font-mono uppercase tracking-wider px-1.5 py-0.5 rounded-[10px] bg-well border border-hairline text-action shrink-0">
                              {proj.category || "DevTools"}
                            </span>
                          </div>
                          {proj.description && (
                            <p className="text-xs text-subtle mt-2 line-clamp-2 leading-relaxed">
                              {proj.description}
                            </p>
                          )}
                        </div>

                        <div className="flex items-center justify-between pt-2.5 border-t border-hairline text-[11px] font-mono text-muted">
                          <div className="flex items-center gap-3 tabular-nums">
                            {proj.language && <span className="text-subtle">{proj.language}</span>}
                            {proj.stars != null && (
                              <span className="inline-flex items-center gap-1">
                                <Star className="w-3 h-3 text-action" />
                                {formatCompactNumber(proj.stars)}
                              </span>
                            )}
                            {proj.good_first_issue_count != null && (
                              <span className="text-positive">
                                {proj.good_first_issue_count} GFI
                              </span>
                            )}
                          </div>
                          <a
                            href={`${proj.html_url}/issues?q=is%3Aissue+is%3Aopen+no%3Aassignee`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-action hover:underline"
                          >
                            Issues <ExternalLink className="w-3 h-3" />
                          </a>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : selectedTab === "community" ? (
            <div className="space-y-6">
              <div className="bg-surface border border-line rounded-[10px] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h2 className="text-lg font-semibold text-ink flex items-center gap-2">
                    Community Submitted Projects
                    <span className="px-2 py-0.5 text-xs font-mono bg-well border border-hairline rounded-[10px] text-action tabular-nums">
                      {communityProjects.length}
                    </span>
                  </h2>
                  <p className="text-xs text-subtle mt-1">
                    Open-source repositories added by maintainers via instant GitHub verification or Pull Request.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setAddProjectOpen(true)}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-action hover:bg-action-hover text-on-action rounded-[10px] text-xs font-semibold transition-colors cursor-pointer shrink-0 min-h-[40px]"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Your Project</span>
                </button>
              </div>

              {loadingCommunityProjects ? (
                <p role="status" className="text-sm text-subtle">Loading community projects…</p>
              ) : communityProjects.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                  {communityProjects.map((proj) => (
                    <div
                      key={proj.id}
                      className="bg-surface border border-line hover:border-edge rounded-[10px] p-4 flex flex-col justify-between gap-3 transition-colors"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <a
                            href={proj.html_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-sm font-semibold text-ink hover:text-action font-mono truncate transition-colors"
                          >
                            {proj.repo_full_name}
                          </a>
                          <span className="text-[11px] font-mono uppercase tracking-wider px-1.5 py-0.5 rounded-[10px] bg-well border border-hairline text-action shrink-0">
                            {proj.category || "DevTools"}
                          </span>
                        </div>
                        {proj.description && (
                          <p className="text-xs text-subtle mt-2 line-clamp-2 leading-relaxed">
                            {proj.description}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center justify-between pt-2.5 border-t border-hairline text-[11px] font-mono text-muted">
                        <div className="flex items-center gap-3 tabular-nums">
                          {proj.language && <span className="text-subtle">{proj.language}</span>}
                          {proj.stars != null && (
                            <span className="inline-flex items-center gap-1">
                              <Star className="w-3 h-3 text-action" />
                              {formatCompactNumber(proj.stars)}
                            </span>
                          )}
                          {proj.good_first_issue_count != null && (
                            <span className="text-positive">
                              {proj.good_first_issue_count} GFI
                            </span>
                          )}
                        </div>
                        <a
                          href={`${proj.html_url}/issues?q=is%3Aissue+is%3Aopen+no%3Aassignee`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-action hover:underline"
                        >
                          Issues <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-center py-14 bg-surface border border-dashed border-line rounded-[10px]">
                  <Plus className="w-8 h-8 text-action mx-auto mb-3" />
                  <h3 className="text-base font-semibold text-ink mb-1">
                    No community projects listed yet
                  </h3>
                  <p className="text-xs text-muted mb-4">
                    Be the first maintainer to list an open-source repository.
                  </p>
                  <button
                    type="button"
                    onClick={() => setAddProjectOpen(true)}
                    className="inline-flex items-center gap-2 px-4 py-2 bg-action hover:bg-action-hover text-on-action rounded-[10px] text-xs font-semibold transition-colors cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Your Project
                  </button>
                </div>
              )}
            </div>
          ) : selectedTab === GSOC_TAB_ID && GSOC_LIVE ? (
            <Suspense
              fallback={
                <div className="flex justify-center py-16">
                  <Loader2 className="w-5 h-5 animate-spin text-action" />
                </div>
              }
            >
              <GsocTab
                userId={userId}
                enabled={Boolean(userId)}
                dismissedUrls={dismissedUrls}
                fetchIssuesPage={fetchExploreIssuesPage}
                renderIssue={(issue) => (
                  <IssueCard
                    issue={issue}
                    activeLanguage=""
                    isBookmarked={bookmarkedIssues.has(issue.html_url)}
                    onToggleBookmark={() => handleBookmark(issue)}
                    onDismiss={() => handleDismissIssue(issue)}
                    onFindSimilar={() => handleOpenSimilar(issue)}
                  />
                )}
              />
            </Suspense>
          ) : selectedTab === "startups" ? (
            <div>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-[10px] bg-surface border border-line flex items-center justify-center shrink-0">
                    <Rocket className="w-5 h-5 text-action" />
                  </div>
                  <div>
                    <h2 className="text-lg font-semibold text-ink">Startup Orgs</h2>
                    <p className="text-xs text-subtle">
                      Contribute to fast-moving engineering startups building open source
                    </p>
                  </div>
                </div>

                <div className="relative w-full sm:w-64">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted" />
                  <input
                    type="text"
                    aria-label="Filter startup organizations"
                    placeholder="Filter by organization..."
                    value={orgSearchQuery}
                    onChange={(e) => setOrgSearchQuery(e.target.value)}
                    className="w-full bg-surface border border-line rounded-[10px] py-2 pl-9 pr-3 text-xs text-ink focus:outline-none focus:border-action transition-colors placeholder:text-muted"
                  />
                </div>
              </div>

              {loadingStartupOrgs ? (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                  {[1, 2, 3, 4, 5, 6].map((i) => (
                    <StartupOrgSkeleton key={i} />
                  ))}
                </div>
              ) : startupOrgs.filter((org) => {
                  if (!orgSearchQuery) return true;
                  const orgName = (org.github_name || org.display_name || "").toLowerCase();
                  return orgName.includes(orgSearchQuery.toLowerCase());
                }).length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                  {startupOrgs
                    .filter((org) => {
                      if (!orgSearchQuery) return true;
                      const orgName = (org.github_name || org.display_name || "").toLowerCase();
                      return orgName.includes(orgSearchQuery.toLowerCase());
                    })
                    .map((org) => (
                      <StartupOrgCard key={org.id} org={org} />
                    ))}
                </div>
              ) : (
                <div className="text-center py-16 bg-surface border border-line rounded-[10px]">
                  <Rocket className="w-8 h-8 text-action mx-auto mb-3" />
                  <h3 className="text-base font-semibold text-ink mb-1">
                    No startup orgs matching filter
                  </h3>
                  <p className="text-xs text-muted">
                    Startup organizations will appear here.
                  </p>
                </div>
              )}
            </div>
          ) : (
            <>
              {issuesInfiniteData?.pages.some(page => page.stale) && (
                <p role="status" className="mb-3 text-xs text-subtle">Showing recently cached GitHub results. Check availability before starting an issue.</p>
              )}
              {(liveError || indexFailed) && (
                <div role="alert" className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-line bg-surface p-4 text-sm text-ink">
                  <span>
                    {liveError && (liveError.message?.startsWith("GitHub") ? liveError.message : "Live issue search is unavailable.")}
                    {indexFailed && " Community issues are temporarily unavailable."}
                  </span>
                  <button type="button" disabled={searching || (coolingDown && !indexFailed)} onClick={retrySearch} className="font-semibold text-action disabled:opacity-50">
                    Retry search
                  </button>
                </div>
              )}
              {(loading || searching) && visibleIssues.length === 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
                  {[1, 2, 3, 4, 5, 6].map((i) => (
                    <IssueSkeleton key={i} />
                  ))}
                </div>
              ) : (
                <>
                  <div
                    className={`grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5 transition-opacity duration-150 ${
                      isIssuesPlaceholder && isIssuesFetching ? "opacity-65" : "opacity-100"
                    }`}
                  >
                    {visibleIssues.map((issue) => (
                      <IssueCard
                        key={issue.id}
                        issue={issue}
                        activeLanguage={filters.language}
                        isBookmarked={bookmarkedIssues.has(issue.html_url)}
                        onToggleBookmark={() => handleBookmark(issue)}
                        onDismiss={() => handleDismissIssue(issue)}
                        onFindSimilar={() => handleOpenSimilar(issue)}
                      />
                    ))}
                  </div>

                  {visibleIssues.length === 0 && !searching && !liveError && !indexFailed && !hasMore && (
                    <div className="text-center py-16 bg-surface border border-line rounded-[10px]">
                      <Search className="w-8 h-8 text-muted mx-auto mb-3" />
                      <h3 className="text-lg font-medium text-ink mb-1.5">
                        No issues match those filters
                      </h3>
                      <p className="text-xs text-subtle mb-5">
                        Try clearing a label or expanding minimum star count.
                      </p>
                      <button
                        type="button"
                        onClick={handleClearFilters}
                        className="px-4 py-2 bg-action hover:bg-action-hover text-on-action rounded-[10px] text-xs font-semibold transition-colors cursor-pointer"
                      >
                        Reset Filters
                      </button>
                    </div>
                  )}

                  {hasMore && !liveError && (
                    <div className="flex justify-center mt-10 pb-8">
                      <button
                        type="button"
                        onClick={loadMore}
                        disabled={isIssuesFetching || isIssuesPlaceholder}
                        className="flex items-center gap-2 px-5 py-2.5 bg-surface border border-line hover:border-edge text-ink rounded-[10px] transition-colors disabled:opacity-50 text-xs font-semibold cursor-pointer min-h-[40px]"
                      >
                        {loadingMore ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <RefreshCw className="w-4 h-4 text-subtle" />
                        )}
                        {loadingMore ? "Loading..." : "Load More Issues"}
                      </button>
                    </div>
                  )}
                </>
              )}
            </>
          )}
        </div>
      </main>

      <SimilarIssuesModal
        sourceIssue={similarSource}
        issues={similarIssues}
        loading={loadingSimilar}
        onClose={() => setSimilarSource(null)}
        onFilterPreset={(preset) => {
          if (activePresetId !== preset.id) {
            handleTogglePreset(preset);
          }
          setSimilarSource(null);
        }}
      />

      <AddProjectModal
        isOpen={addProjectOpen}
        onClose={() => setAddProjectOpen(false)}
        user={user}
        onSubmitted={() => {
          queryClient.invalidateQueries({ queryKey: ["explore", "community_projects"] });
          queryClient.invalidateQueries({ queryKey: ["explore", "indexed_community_issues"] });
        }}
      />

      <MobileBottomNav />
    </div>
  );
};

/* --- Sub Components --- */

const TabButton = ({ label, active, onClick, onPrefetch, icon: Icon, isPremium }) => (
  <button
    type="button"
    onClick={onClick}
    onPointerEnter={onPrefetch}
    onFocus={onPrefetch}
    aria-pressed={active}
    className={`px-3 py-2 rounded-lg text-[13px] font-medium transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
      active
        ? isPremium
          ? "bg-action text-on-action font-semibold"
        : "bg-surface text-action shadow-sm font-semibold"
        : isPremium
          ? "text-action hover:bg-tint"
          : "text-subtle hover:text-ink hover:bg-tint"
    }`}
  >
    {Icon && (
      <Icon
        className={`w-3.5 h-3.5 ${
          active
            ? isPremium
              ? "text-on-action"
              : "text-action"
            : isPremium
              ? "text-action"
              : "text-muted"
        }`}
      />
    )}
    {label}
  </button>
);

const IssueCard = ({ issue, activeLanguage, isBookmarked, onToggleBookmark, onDismiss, onFindSimilar }) => {
  const repoName = issue.repository_url.split("/").slice(-2).join("/");
  const timeAgo = formatTimeAgo(issue.created_at);
  const [kitOpen, setKitOpen] = useState(false);
  const readiness = issue._readiness || scoreIssueReadiness(issue);
  const starLabel = formatCompactNumber(issue.repo_stars);
  const commentsCount = Number(issue.comments ?? 0);
  const affinityBoost = (issue._affinity?.delta ?? 0) >= 4;

  const readinessToneClass =
    readiness.tier === "strong"
      ? "bg-action/10 text-action border-action/35"
      : readiness.tier === "good"
        ? "bg-positive/10 text-positive border-positive/30"
        : "bg-well text-subtle border-hairline";

  const signalChips = readiness.signals.slice(0, 2);

  return (
    <div className="issue-tile p-5 group flex flex-col h-full">
      <div className="flex items-start justify-between mb-3.5 gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-[10px] bg-well flex items-center justify-center border border-hairline overflow-hidden shrink-0">
            <img loading="lazy" decoding="async" src={issue.user.avatar_url} alt="" className="w-6 h-6 rounded-[5px] object-cover" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 min-w-0">
              <a
                href={withUTM(issue.html_url, { medium: "explore", content: "repo_link" })}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs text-subtle hover:text-ink font-mono font-medium transition-colors block truncate"
                onClick={() =>
                  trackIssueClick({
                    issueUrl: issue.html_url,
                    source: "explore",
                    repo: repoName,
                    action: "repo_link",
                  })
                }
              >
                {repoName}
              </a>
              {issue._from_community_index && (
                <span
                  title="Indexed directly from a community-submitted repository"
                  className="text-[10px] font-mono uppercase tracking-wider px-1.5 py-0.5 rounded-[10px] bg-action/10 border border-action/35 text-action shrink-0"
                >
                  Community
                </span>
              )}
            </div>
            <div className="flex items-center gap-2.5 text-xs text-muted font-mono mt-0.5 tabular-nums">
              {starLabel !== null && (
                <span className="inline-flex items-center gap-1" title={`${issue.repo_stars} GitHub stars`}>
                  <Star className="w-3 h-3 text-action" />
                  <span>{starLabel}</span>
                </span>
              )}
              <span className="inline-flex items-center gap-1" title={`${commentsCount} comments on issue`}>
                <MessageSquare className="w-3 h-3 text-muted" />
                <span>{starLabel === null ? `${commentsCount} replies` : commentsCount}</span>
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span
            title={readiness.reasons.join(" · ") || "Rule-based issue readiness score"}
            className={`text-xs font-mono px-2 py-0.5 rounded-[10px] border tabular-nums select-none ${readinessToneClass}`}
          >
            Fit {readiness.score}
          </span>
          <span className="text-xs text-muted font-mono tabular-nums">{timeAgo}</span>
          <button
            type="button"
            aria-label={`Not for me: ${repoName} #${issue.number}`}
            title="Hide issue & tune recommendations"
            onClick={(e) => {
              e.preventDefault();
              onDismiss?.();
            }}
            className="p-1.5 rounded-[10px] border bg-well text-muted hover:text-ink border-hairline hover:border-edge transition-colors cursor-pointer"
          >
            <EyeOff className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            aria-label={isBookmarked ? `Remove bookmark for ${repoName} #${issue.number}` : `Bookmark ${repoName} #${issue.number}`}
            onClick={(e) => {
              e.preventDefault();
              onToggleBookmark();
            }}
            className={`p-1.5 rounded-[10px] border transition-colors cursor-pointer ${
              isBookmarked
                ? "bg-warning/10 text-warning border-warning/40"
                : "bg-well text-muted hover:text-ink border-hairline hover:border-edge"
            }`}
          >
            {isBookmarked ? (
              <BookmarkCheck className="w-3.5 h-3.5" />
            ) : (
              <Bookmark className="w-3.5 h-3.5" />
            )}
          </button>
        </div>
      </div>

      <h3 className="text-lg font-bold text-ink mb-2 leading-snug group-hover:text-action transition-colors line-clamp-2">
        <a
          href={withUTM(issue.html_url, { medium: "explore", content: "title_click" })}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() =>
            trackIssueClick({
              issueUrl: issue.html_url,
              source: "explore",
              repo: repoName,
              action: "title_click",
            })
          }
        >
          {issue.title}
        </a>
      </h3>

      <p className="text-xs text-subtle leading-relaxed mb-4 line-clamp-3 flex-1">
        {readiness.summary || "No concise description provided — inspect the GitHub thread for context."}
      </p>

      {issue.repo_health?.health_summary && (
        <div
          title={`Repo Health Score: ${issue.repo_health.health_score ?? "—"}/100`}
          className="mb-4 px-2.5 py-1.5 rounded-[10px] bg-well border border-hairline flex items-center gap-2 text-xs font-mono text-subtle truncate"
        >
          <span
            className={`w-1.5 h-1.5 rounded-full shrink-0 ${
              issue.repo_health.health_tier === "healthy"
                ? "bg-positive"
                : issue.repo_health.health_tier === "moderate"
                  ? "bg-warning"
                  : "bg-muted"
            }`}
            aria-hidden="true"
          />
          <span className="truncate">{issue.repo_health.health_summary}</span>
        </div>
      )}

      <div className="flex items-center justify-between mt-auto pt-3.5 border-t border-hairline gap-2">
        <div className="flex flex-wrap gap-1.5 min-w-0">
          {readiness.taskType && (
            <Badge label={readiness.taskType} tone="neutral" />
          )}
          {affinityBoost && (
            <Badge
              key="affinity"
              label="Tailored"
              tone="positive"
              title={issue._affinity?.reasons?.join(" · ") || "Matches your saved history"}
            />
          )}
          {signalChips.map((signal) => (
            <Badge key={signal.key} label={signal.label} tone={signal.tone} />
          ))}
          {!readiness.taskType && signalChips.length === 0 &&
            issue.labels.slice(0, 2).map((label) => (
              <Badge key={label.id} label={label.name} tone="neutral" />
            ))}
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => onFindSimilar?.()}
            title="Find similar issues"
            className="inline-flex items-center gap-1 px-2 py-1.5 rounded-[10px] bg-well border border-line text-subtle hover:border-edge hover:text-ink transition-colors text-xs font-medium cursor-pointer"
          >
            <Layers className="w-3 h-3" />
            Similar
          </button>
          <button
            type="button"
            onClick={() => setKitOpen(true)}
            title="Generate a Contribution Kit for this issue"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[10px] bg-well border border-line text-ink hover:border-action/60 hover:text-action transition-colors text-xs font-medium cursor-pointer"
          >
            <Wrench className="w-3 h-3" />
            Kit
          </button>
          <a
            href={withUTM(issue.html_url, { medium: "explore", content: "external_icon" })}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Open ${repoName} issue on GitHub`}
            className="p-1.5 rounded-[10px] text-muted hover:text-ink hover:bg-wash transition-colors"
            onClick={() =>
              trackIssueClick({
                issueUrl: issue.html_url,
                source: "explore",
                repo: repoName,
                action: "external_link",
              })
            }
          >
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>

      <ContributionKitModal
        issue={{
          url: issue.html_url,
          title: issue.title,
          body: issue.body,
          repo: repoName,
          language: activeLanguage || issue.language || "",
        }}
        isOpen={kitOpen}
        onClose={() => setKitOpen(false)}
      />
    </div>
  );
};

const Badge = ({ label, tone = "neutral", title }) => {
  const display = label.length > 18 ? label.substring(0, 18) + "..." : label;
  const toneClass =
    tone === "warn"
      ? "bg-warning/10 text-warning border-warning/30"
      : tone === "positive"
        ? "bg-positive/10 text-positive border-positive/30"
        : "bg-well text-subtle border-hairline";

  return (
    <span
      title={title}
      className={`text-xs font-mono px-2 py-0.5 rounded-[10px] border select-none ${toneClass}`}
    >
      {display}
    </span>
  );
};

const TASK_TO_PRESET_ID = {
  Docs: "docs",
  Tests: "tests",
  UI: "ui",
  "Bug fix": "bug",
};

const SimilarIssuesModal = ({ sourceIssue, issues, loading, onClose, onFilterPreset }) => {
  useEffect(() => {
    if (!sourceIssue) return;
    const onKeyDown = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [sourceIssue, onClose]);

  if (!sourceIssue) return null;

  const sourceRepo = sourceIssue.repository_url?.split("/").slice(-2).join("/") || "";
  const sourceReadiness = sourceIssue._readiness || scoreIssueReadiness(sourceIssue);
  const presetId = TASK_TO_PRESET_ID[sourceReadiness.taskType];
  const matchingPreset = presetId ? EXPLORE_PRESETS.find((p) => p.id === presetId) : null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="similar-issues-title"
    >
      <div
        className="w-full max-w-2xl bg-surface border border-line rounded-[10px] shadow-2xl overflow-hidden flex flex-col max-h-[85vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-hairline flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs font-mono text-action mb-1">
              <Layers className="w-3.5 h-3.5 shrink-0" />
              <span>SIMILAR ISSUES</span>
              {sourceReadiness.taskType && (
                <span className="px-1.5 py-0.5 rounded-[10px] bg-well border border-line text-subtle">
                  {sourceReadiness.taskType}
                </span>
              )}
            </div>
            <h2 id="similar-issues-title" className="text-sm font-semibold text-ink truncate">
              {sourceIssue.title}
            </h2>
            <p className="text-xs font-mono text-muted truncate mt-0.5">{sourceRepo}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close similar issues"
            className="p-1.5 rounded-[10px] text-muted hover:text-ink hover:bg-wash cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-3">
          {loading && issues.length === 0 ? (
            <div className="py-10 flex items-center justify-center gap-2 text-xs text-subtle">
              <Loader2 className="w-4 h-4 animate-spin text-action" />
              Finding related issues...
            </div>
          ) : issues.length === 0 ? (
            <div className="py-10 text-center bg-well border border-hairline rounded-[10px] px-4">
              <p className="text-xs text-subtle">
                No close alternatives loaded yet for this repo or task type.
              </p>
            </div>
          ) : (
            issues.slice(0, 4).map((candidate) => {
              const cRepo = candidate.repository_url?.split("/").slice(-2).join("/") || "";
              const cReadiness = candidate._readiness || scoreIssueReadiness(candidate);
              const cStars = formatCompactNumber(candidate.repo_stars);
              return (
                <div
                  key={candidate.id}
                  className="p-3.5 rounded-[10px] bg-well border border-hairline hover:border-edge transition-colors flex flex-col gap-2"
                >
                  <div className="flex items-center justify-between gap-2 text-xs font-mono">
                    <span className="text-subtle truncate">{cRepo}</span>
                    <div className="flex items-center gap-2 shrink-0 tabular-nums">
                      {cStars !== null && (
                        <span className="inline-flex items-center gap-1 text-muted">
                          <Star className="w-3 h-3 text-action" />
                          {cStars}
                        </span>
                      )}
                      <span className="px-1.5 py-0.5 rounded-[10px] bg-surface border border-line text-action">
                        Fit {cReadiness.score}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-start justify-between gap-3">
                    <a
                      href={withUTM(candidate.html_url, { medium: "explore", content: "similar_modal" })}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() =>
                        trackIssueClick({
                          issueUrl: candidate.html_url,
                          source: "explore_similar",
                          repo: cRepo,
                          action: "similar_issue_click",
                        })
                      }
                      className="text-sm font-medium text-ink hover:text-action transition-colors leading-snug"
                    >
                      {candidate.title}
                    </a>
                    <a
                      href={withUTM(candidate.html_url, { medium: "explore", content: "similar_modal_ext" })}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`Open ${cRepo} issue on GitHub`}
                      className="p-1.5 rounded-[10px] text-muted hover:text-ink hover:bg-wash shrink-0"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                  {candidate.repo_health?.health_summary && (
                    <p className="text-xs font-mono text-muted truncate">
                      {candidate.repo_health.health_summary}
                    </p>
                  )}
                </div>
              );
            })
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-hairline bg-paper flex items-center justify-between gap-3">
          {matchingPreset ? (
            <button
              type="button"
              onClick={() => onFilterPreset?.(matchingPreset)}
              className="px-3 py-1.5 rounded-[10px] bg-action hover:bg-action-hover text-on-action text-xs font-semibold transition-colors cursor-pointer"
            >
              Filter feed: {matchingPreset.label}
            </button>
          ) : (
            <span className="text-xs text-muted">
              Showing up to 4 related issues
            </span>
          )}
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 rounded-[10px] bg-surface border border-line hover:border-edge text-xs text-ink cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};

const TrustedRepoCard = ({ repo }) => {
  const [imgError, setImgError] = useState(false);

  const difficultyStyles = {
    beginner: "bg-positive/10 text-positive border-positive/30",
    intermediate: "bg-warning/10 text-warning border-warning/30",
    advanced: "bg-danger/10 text-danger border-danger/30",
  };

  const badgeClass = difficultyStyles[repo.difficulty] || difficultyStyles.beginner;

  const getOwner = () => {
    if (repo.github_url) {
      try {
        const urlParts = repo.github_url.replace(/\/$/, "").split("/");
        if (urlParts.length >= 4) return urlParts[3];
      } catch (e) {
        console.error(e);
      }
    }
    if (repo.name && repo.name.includes("/")) {
      return repo.name.split("/")[0];
    }
    return null;
  };

  const owner = getOwner();
  const logoSrc = repo.logo_url || (owner ? `https://github.com/${owner}.png?size=40` : null);

  return (
    <div className="bg-surface border border-line hover:border-edge rounded-[10px] p-5 transition-colors group flex flex-col">
      <div className="flex items-start justify-between mb-3 gap-2">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-[10px] bg-well flex items-center justify-center border border-hairline overflow-hidden shrink-0">
            {logoSrc && !imgError ? (
              <img loading="lazy" decoding="async"
                src={logoSrc}
                alt={repo.title}
                className="w-full h-full object-cover"
                onError={() => setImgError(true)}
              />
            ) : (
              <Shield className="w-4 h-4 text-positive" />
            )}
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-ink group-hover:text-action transition-colors truncate flex items-center gap-1.5">
              <a
                href={repo.github_url}
                target="_blank"
                rel="noopener noreferrer"
                className="truncate hover:underline"
              >
                {repo.title}
              </a>
              {repo.verified && (
                <span
                  title="Verified Repository"
                  className="inline-flex items-center justify-center w-4 h-4 rounded-[10px] bg-positive/10 text-positive border border-positive/30 text-[10px] font-mono shrink-0"
                >
                  ✓
                </span>
              )}
            </h3>
            <p className="text-[11px] text-muted font-mono mt-0.5 truncate">
              {repo.organization ? `${repo.organization} / ${repo.name}` : repo.name}
            </p>
          </div>
        </div>
        <span
          className={`text-[11px] font-mono uppercase tracking-wider px-2 py-0.5 rounded-[10px] border shrink-0 ${badgeClass}`}
        >
          {repo.difficulty}
        </span>
      </div>

      <p className="text-xs text-subtle leading-relaxed mb-4 line-clamp-2 flex-1">
        {repo.description}
      </p>

      <div className="flex items-center justify-between pt-3 border-t border-hairline">
        <div className="flex items-center gap-3.5 text-xs font-mono text-subtle tabular-nums">
          <span className="flex items-center gap-1">
            <Star className="w-3.5 h-3.5 text-muted" />
            {repo.stars?.toLocaleString() || 0}
          </span>
          {repo.language && (
            <span className="flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-action" />
              {repo.language}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          {repo.tags && repo.tags.length > 0 && (
            <span className="text-[11px] font-mono px-2 py-0.5 rounded-[10px] bg-well text-subtle border border-hairline">
              {repo.tags[0]}
            </span>
          )}
          {repo.website && (
            <a
              href={repo.website}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`Visit ${repo.title} website`}
              className="text-muted hover:text-action transition-colors p-1"
            >
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}
        </div>
      </div>
    </div>
  );
};

const StartupOrgCard = ({ org }) => {
  const [imgError, setImgError] = useState(false);

  const categoryStyles = {
    "AI/ML": "bg-action/10 text-action border-action/30",
    DevTools: "bg-positive/10 text-positive border-positive/30",
    Infrastructure: "bg-warning/10 text-warning border-warning/30",
    Security: "bg-danger/10 text-danger border-danger/30",
    Data: "bg-positive/10 text-positive border-positive/30",
    Cloud: "bg-subtle/10 text-subtle border-subtle/30",
    FinTech: "bg-warning/10 text-warning border-warning/30",
  };

  const badgeClass =
    categoryStyles[org.category] || "bg-well text-subtle border-line";

  return (
    <a
      href={org.github_url || `https://github.com/${org.github_name}`}
      target="_blank"
      rel="noopener noreferrer"
      className="bg-surface border border-line hover:border-action/60 rounded-[10px] p-5 transition-colors group flex flex-col"
    >
      <div className="flex items-start justify-between mb-3 gap-2">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-[10px] bg-well flex items-center justify-center border border-hairline overflow-hidden shrink-0">
            {!imgError ? (
              <img loading="lazy" decoding="async"
                src={`https://github.com/${org.github_name}.png?size=40`}
                alt={org.display_name || org.github_name}
                className="w-full h-full object-cover"
                onError={() => setImgError(true)}
              />
            ) : (
              <Rocket className="w-4 h-4 text-action" />
            )}
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-ink group-hover:text-action transition-colors truncate">
              {org.display_name || org.github_name}
            </h3>
            <p className="text-[11px] text-muted font-mono mt-0.5 truncate">{org.github_name}</p>
          </div>
        </div>
        {org.category && (
          <span
            className={`text-[11px] font-mono uppercase tracking-wider px-2 py-0.5 rounded-[10px] border shrink-0 ${badgeClass}`}
          >
            {org.category}
          </span>
        )}
      </div>

      <p className="text-xs text-subtle leading-relaxed mb-4 line-clamp-2 flex-1">
        {org.description || "Open-source startup organization"}
      </p>

      <div className="flex items-center justify-between pt-3 border-t border-hairline">
        <div className="flex items-center gap-3.5 text-xs font-mono text-subtle tabular-nums">
          <span className="flex items-center gap-1">
            <Star className="w-3.5 h-3.5 text-muted" />
            {org.stars == null
              ? "—"
              : org.stars >= 1000
              ? `${(org.stars / 1000).toFixed(1)}k`
              : org.stars.toLocaleString()}
          </span>
          {org.country && (
            <span className="flex items-center gap-1">
              <Globe className="w-3.5 h-3.5 text-muted" />
              {org.country}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          {org.founded_year && (
            <span className="text-[11px] px-2 py-0.5 rounded-[10px] bg-well text-subtle border border-hairline font-mono tabular-nums">
              Est. {org.founded_year}
            </span>
          )}
          {org.website && (
            <ExternalLink className="w-3.5 h-3.5 text-muted group-hover:text-action transition-colors" />
          )}
        </div>
      </div>
    </a>
  );
};

const StartupOrgSkeleton = () => (
  <div className="bg-surface border border-hairline rounded-[10px] p-5 h-[180px] animate-pulse">
    <div className="flex items-center gap-3 mb-4">
      <div className="w-9 h-9 rounded-[10px] bg-tint" />
      <div className="space-y-2 flex-1">
        <div className="w-3/4 h-3 bg-tint rounded-[10px]" />
        <div className="w-1/2 h-2.5 bg-tint rounded-[10px]" />
      </div>
    </div>
    <div className="space-y-2 mb-4">
      <div className="w-full h-2.5 bg-tint rounded-[10px]" />
      <div className="w-2/3 h-2.5 bg-tint rounded-[10px]" />
    </div>
    <div className="flex gap-4 pt-3 border-t border-hairline">
      <div className="w-16 h-2.5 bg-tint rounded-[10px]" />
      <div className="w-16 h-2.5 bg-tint rounded-[10px]" />
    </div>
  </div>
);

const TrustedRepoSkeleton = StartupOrgSkeleton;

const IssueSkeleton = () => (
  <div className="bg-surface border border-hairline rounded-[10px] p-5 h-[280px] animate-pulse">
    <div className="flex items-center gap-3 mb-5">
      <div className="w-9 h-9 rounded-[10px] bg-tint" />
      <div className="space-y-2 flex-1">
        <div className="w-24 h-3 bg-tint rounded-[10px]" />
        <div className="w-12 h-2.5 bg-tint rounded-[10px]" />
      </div>
    </div>
    <div className="w-full h-5 bg-tint rounded-[10px] mb-3" />
    <div className="w-2/3 h-5 bg-tint rounded-[10px] mb-6" />
    <div className="space-y-2">
      <div className="w-full h-2.5 bg-tint rounded-[10px]" />
      <div className="w-full h-2.5 bg-tint rounded-[10px]" />
      <div className="w-3/4 h-2.5 bg-tint rounded-[10px]" />
    </div>
  </div>
);

export default ExplorePage;
