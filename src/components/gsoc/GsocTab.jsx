import React, { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useInfiniteQuery, useQuery, keepPreviousData } from "@tanstack/react-query";
import {
  Award,
  BookOpen,
  CalendarClock,
  ExternalLink,
  Github,
  Lightbulb,
  Loader2,
  MessageSquare,
  RefreshCw,
  Search,
  X,
} from "lucide-react";
import { GSOC_SECTION, getNextGsocMilestone } from "../../config/gsoc";
import { enrichAndSortIssues } from "../../utils/issueQualityFilter";
import { diversifyByRepo } from "../../utils/issueDiversity";
import { getLoadedGsocData, loadGsocData } from "./gsocData";

/**
 * Explore → "GSoC <year>" tab.
 *
 * Seasonal and self-contained: ExplorePage only mounts it while
 * isGsocSectionLive() is true (see src/config/gsoc.js). Org data comes from
 * src/data/gsoc-orgs.json, rebuilt by `npm run sync-gsoc`.
 *
 * Props supplied by ExplorePage so issues share its fetching and cards:
 *   fetchIssuesPage  – same signature as ExplorePage's fetchExploreIssuesPage
 *   renderIssue      – renders one issue with ExplorePage's IssueCard
 *   dismissedUrls    – Set of issue URLs the user has hidden
 *   enabled          – whether issue fetching is allowed (signed in)
 *
 * Shareable deep links (survive the GitHub sign-in redirect):
 *   /explore?tab=gsoc&view=issues            → issues from all likely orgs (≥30 loaded)
 *   /explore?tab=gsoc&view=issues&org=<slug> → one org's issues
 */

const TIER_STYLES = {
  confirmed: "text-[#0F0F0F] bg-[#DAFA9C] border-[#DAFA9C]",
  "very-likely": "text-[#34D399] bg-[#34D399]/10 border-[#34D399]/40",
  likely: "text-[#DAFA9C] bg-[#DAFA9C]/10 border-[#DAFA9C]/40",
  possible: "text-[#F59E0B] bg-[#F59E0B]/10 border-[#F59E0B]/40",
};
const TIER_LABELS = {
  confirmed: "Confirmed",
  "very-likely": "Very likely",
  likely: "Likely",
  possible: "Possible",
};
// The section only lists orgs that are in, or might be in, this year's program.
const SHOWN_TIERS = ["confirmed", "very-likely", "likely", "possible"];
const TIER_ORDER = Object.fromEntries(SHOWN_TIERS.map((t, i) => [t, i]));

const ISSUE_LABELS = [
  { id: "good first issue", label: "Good first issue" },
  { id: "help wanted", label: "Help wanted" },
  { id: "", label: "Any open issue" },
];
const ISSUE_LANGUAGES = ["", "Python", "JavaScript", "TypeScript", "C++", "C", "Java", "Rust", "Go", "Kotlin", "Dart"];
const ORG_PAGE_SIZE = 30;
// The "all orgs" issue view keeps pulling org batches until this many issues show.
const MIN_INITIAL_ISSUES = 30;
const MAX_AUTO_BATCHES = 6;

// GitHub search queries are capped at 256 characters. The fixed part of the
// Explore query (state, exclusions, label, language) uses ~130–175 of them.
const BASE_QUERY_CHARS = 135;
const QUERY_CHAR_LIMIT = 248;


const formatDate = (iso) =>
  new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });

const daysUntil = (iso) => Math.max(0, Math.ceil((Date.parse(iso) - Date.now()) / 86400000));

const issueOwner = (issue) => {
  const src = issue.repository_url || issue.html_url || "";
  const m = src.match(/(?:repos\/|github\.com\/)([\w.-]+)\/([\w.-]+)/i);
  return m ? { owner: m[1].toLowerCase(), repo: `${m[1]}/${m[2]}`.toLowerCase() } : null;
};

/** Splits org search targets into query-sized batches. */
function buildBatches(orgs, labelId, language) {
  const budget =
    QUERY_CHAR_LIMIT -
    BASE_QUERY_CHARS -
    (labelId ? labelId.length + 9 : 0) -
    (language ? language.length + 10 : 0);
  const batches = [];
  let current = [];
  let used = 0;
  for (const org of orgs) {
    const term = org.github.query;
    if (current.length && used + term.length + 1 > budget) {
      batches.push(current);
      current = [];
      used = 0;
    }
    current.push(term);
    used += term.length + 1;
  }
  if (current.length) batches.push(current);
  return batches.map((terms) => terms.join(" "));
}

const GsocTab = ({ fetchIssuesPage, renderIssue, dismissedUrls, enabled = true }) => {
  const [searchParams] = useSearchParams();
  const urlView = searchParams.get("view") === "issues" ? "issues" : null;
  const urlOrg = searchParams.get("org") || "";
  const [view, setView] = useState(urlView || "orgs");
  const [query, setQuery] = useState("");
  const [tier, setTier] = useState("all");
  const [category, setCategory] = useState("");
  const [sort, setSort] = useState("likelihood");
  const [orgLimit, setOrgLimit] = useState(ORG_PAGE_SIZE);
  const [issueOrgSlug, setIssueOrgSlug] = useState(urlOrg);

  // Follow deep-link changes (e.g. landing back here after sign-in).
  useEffect(() => {
    if (urlView) setView(urlView);
    if (urlOrg) {
      setIssueOrgSlug(urlOrg);
      setView("issues");
    }
  }, [urlView, urlOrg]);
  const [issueLabel, setIssueLabel] = useState("good first issue");
  const [issueLanguage, setIssueLanguage] = useState("");

  const { data, isLoading: loadingData, isError: dataError } = useQuery({
    queryKey: ["gsoc", "orgs", GSOC_SECTION.year],
    queryFn: loadGsocData,
    initialData: getLoadedGsocData,
    staleTime: Infinity,
    gcTime: Infinity,
  });

  const orgs = useMemo(
    () => (data?.orgs || []).filter((o) => SHOWN_TIERS.includes(o.tier)),
    [data]
  );

  const orgsByGithub = useMemo(() => {
    const map = new Map();
    for (const o of orgs) {
      if (!o.github) continue;
      if (o.github.repo) map.set(`${o.github.owner}/${o.github.repo}`.toLowerCase(), o);
      if (!map.has(o.github.owner.toLowerCase())) map.set(o.github.owner.toLowerCase(), o);
    }
    return map;
  }, [orgs]);

  const categories = useMemo(() => {
    const set = new Set();
    orgs.forEach((o) => o.categories.forEach((c) => set.add(c)));
    return [...set].sort();
  }, [orgs]);

  const tierCounts = useMemo(() => {
    const counts = { all: orgs.length };
    orgs.forEach((o) => {
      counts[o.tier] = (counts[o.tier] || 0) + 1;
    });
    return counts;
  }, [orgs]);

  const filteredOrgs = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = orgs.filter((o) => {
      if (tier !== "all" && o.tier !== tier) return false;
      if (category && !o.categories.includes(category)) return false;
      if (!q) return true;
      const hay = [o.name, o.tagline, ...o.techTags, ...o.topicTags, ...o.projectTechTags]
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });
    const bySort = {
      likelihood: (a, b) =>
        TIER_ORDER[a.tier] - TIER_ORDER[b.tier] || b.likelihood - a.likelihood || b.recentSlots - a.recentSlots,
      slots: (a, b) => b.recentSlots - a.recentSlots || b.likelihood - a.likelihood,
      name: (a, b) => a.name.localeCompare(b.name),
    };
    return [...list].sort(bySort[sort] || bySort.likelihood);
  }, [orgs, query, tier, category, sort]);

  const githubOrgs = useMemo(() => orgs.filter((o) => o.github), [orgs]);
  const selectedIssueOrg = issueOrgSlug ? orgs.find((o) => o.slug === issueOrgSlug) : null;

  const batches = useMemo(
    () => buildBatches(githubOrgs, issueLabel, issueLanguage),
    [githubOrgs, issueLabel, issueLanguage]
  );

  const {
    data: issuePages,
    isLoading: loadingIssues,
    isFetching: fetchingIssues,
    isFetchingNextPage,
    hasNextPage,
    fetchNextPage,
  } = useInfiniteQuery({
    queryKey: [
      "gsoc",
      "issues",
      GSOC_SECTION.year,
      { org: issueOrgSlug, label: issueLabel, language: issueLanguage, batches: batches.length },
    ],
    queryFn: async ({ pageParam }) => {
      const singleOrg = Boolean(selectedIssueOrg?.github);
      const keywords = singleOrg ? selectedIssueOrg.github.query : batches[pageParam] || "";
      const result = await fetchIssuesPage({
        pageParam: singleOrg ? pageParam : 1,
        labels: issueLabel ? [issueLabel] : [],
        language: issueLanguage,
        keywords,
        sort: "updated",
        minStarsInt: 0,
        isTrending: false,
        trustedReposList: [],
      });
      return { ...result, cursor: pageParam, singleOrg };
    },
    initialPageParam: issueOrgSlug ? 1 : 0,
    getNextPageParam: (last) => {
      if (last.singleOrg) {
        return last.rawCount === 30 && last.page * 30 < last.cappedTotal ? last.cursor + 1 : undefined;
      }
      return last.cursor + 1 < batches.length ? last.cursor + 1 : undefined;
    },
    enabled: enabled && view === "issues" && batches.length > 0 && (!issueOrgSlug || Boolean(selectedIssueOrg?.github)),
    staleTime: 10 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
    placeholderData: keepPreviousData,
    refetchOnWindowFocus: false,
  });

  const issues = useMemo(() => {
    const seen = new Set();
    const items = [];
    for (const page of issuePages?.pages || []) {
      for (const issue of page.items || []) {
        if (!issue?.html_url || seen.has(issue.html_url) || dismissedUrls?.has(issue.html_url)) continue;
        seen.add(issue.html_url);
        const ref = issueOwner(issue);
        const org = ref ? orgsByGithub.get(ref.repo) || orgsByGithub.get(ref.owner) : null;
        items.push({ ...issue, _gsocOrg: org ? { name: org.name, tier: org.tier, slug: org.slug } : null });
      }
    }
    // Round-robin across repos so one large org (e.g. Apache) does not fill the grid.
    return diversifyByRepo(enrichAndSortIssues(items, "best"));
  }, [issuePages, dismissedUrls, orgsByGithub]);

  // Shared links promise a full page of issues: top up from further org batches.
  const loadedBatches = issuePages?.pages?.length || 0;
  useEffect(() => {
    if (
      view === "issues" &&
      !issueOrgSlug &&
      issues.length < MIN_INITIAL_ISSUES &&
      hasNextPage &&
      !fetchingIssues &&
      loadedBatches > 0 &&
      loadedBatches < MAX_AUTO_BATCHES
    ) {
      fetchNextPage();
    }
  }, [view, issueOrgSlug, issues.length, hasNextPage, fetchingIssues, loadedBatches, fetchNextPage]);

  const issueOrgCount = useMemo(
    () => new Set(issues.map((i) => i._gsocOrg?.slug).filter(Boolean)).size,
    [issues]
  );

  const openIssuesFor = (org) => {
    setIssueOrgSlug(org.slug);
    setView("issues");
  };

  const nextMilestone = getNextGsocMilestone();
  const isForecast = data?.status !== "official-list-published";
  const years = data?.historyYears || [];
  const docsBase = `/docs/${GSOC_SECTION.docsSection}`;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="bg-[#141518] border border-[#2B2E36] rounded-[4px] p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-[4px] bg-[#0B0C0E] border border-[#2B2E36] flex items-center justify-center shrink-0">
            <Award className="w-5 h-5 text-[#F59E0B]" />
          </div>
          <div>
            <h2 className="text-lg font-semibold text-[#F4F4F0]">
              Google Summer of Code {GSOC_SECTION.year}
            </h2>
            <p className="text-xs text-[#A8ADB6] mt-1 max-w-2xl leading-relaxed">
              {isForecast
                ? `Organizations likely to take part, ranked by their ${years[0] ?? ""}–${years.at?.(-1) ?? ""} GSoC history, and their open beginner issues. Start contributing now — mentors pick people they already know.`
                : `Organizations accepted into GSoC ${GSOC_SECTION.year} and their open beginner issues.`}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {nextMilestone && (
            <span className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[4px] bg-[#0B0C0E] border border-[#22242A] text-xs text-[#F4F4F0]">
              <CalendarClock className="w-3.5 h-3.5 text-[#F59E0B]" />
              <span>
                {nextMilestone.label}: <span className="font-mono text-[#DAFA9C]">{formatDate(nextMilestone.date)}</span>
                <span className="text-[#8C929C]"> · {daysUntil(nextMilestone.date)}d</span>
              </span>
            </span>
          )}
          <Link
            to={`${docsBase}/preparation-roadmap`}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#DAFA9C] hover:bg-[#C7F275] text-[#0F0F0F] rounded-[4px] text-xs font-semibold transition-colors"
          >
            <BookOpen className="w-3.5 h-3.5" />
            Prep guide
          </Link>
        </div>
      </div>

      {isForecast && (
        <p className="text-xs text-[#8C929C] leading-relaxed">
          Google publishes the official {GSOC_SECTION.year} list on{" "}
          <span className="text-[#F4F4F0]">{formatDate(GSOC_SECTION.timeline.find((m) => m.id === "orgsAnnounced")?.date)}</span>.
          Until then this is a forecast from the{" "}
          <a
            href="https://summerofcode.withgoogle.com/archive"
            target="_blank"
            rel="noopener noreferrer"
            className="text-[#DAFA9C] hover:underline"
          >
            official GSoC archive
          </a>
          . Slots = contributors the org mentored in its latest GSoC year.
        </p>
      )}

      {/* View switch */}
      <div className="bg-[#141518] p-1 rounded-[4px] inline-flex border border-[#2B2E36]">
        {[
          { id: "orgs", label: `Organizations${orgs.length ? ` (${orgs.length})` : ""}` },
          { id: "issues", label: "Issues" },
        ].map((v) => (
          <button
            key={v.id}
            type="button"
            onClick={() => setView(v.id)}
            className={`px-3 py-1.5 rounded-[4px] text-xs font-medium transition-colors cursor-pointer ${
              view === v.id
                ? "bg-[#1C1E23] text-[#F4F4F0] border border-[#2B2E36] font-semibold"
                : "text-[#A8ADB6] hover:text-[#F4F4F0] border border-transparent"
            }`}
          >
            {v.label}
          </button>
        ))}
      </div>

      {loadingData ? (
        <div className="flex items-center gap-2 text-xs text-[#8C929C] py-10 justify-center">
          <Loader2 className="w-4 h-4 animate-spin text-[#DAFA9C]" /> Loading GSoC organizations…
        </div>
      ) : dataError ? (
        <p className="text-xs text-[#F87171] py-10 text-center">Could not load the GSoC organization list.</p>
      ) : view === "orgs" ? (
        <OrgsView
          {...{ query, setQuery, tier, setTier, tierCounts, category, setCategory, categories, sort, setSort }}
          orgs={filteredOrgs}
          limit={orgLimit}
          onShowMore={() => setOrgLimit((n) => n + ORG_PAGE_SIZE)}
          onFindIssues={openIssuesFor}
          years={years}
        />
      ) : (
        <div className="space-y-4">
          <div className="flex flex-col md:flex-row md:items-center gap-2.5">
            <select
              aria-label="GSoC organization"
              value={issueOrgSlug}
              onChange={(e) => setIssueOrgSlug(e.target.value)}
              className="bg-[#141518] border border-[#2B2E36] rounded-[4px] py-2 px-3 text-xs text-[#F4F4F0] focus:outline-none focus:border-[#DAFA9C] md:w-72"
            >
              <option value="">All likely GSoC orgs ({githubOrgs.length} on GitHub)</option>
              {githubOrgs.map((o) => (
                <option key={o.slug} value={o.slug}>
                  {o.name} · {TIER_LABELS[o.tier]}
                </option>
              ))}
            </select>
            <div className="flex flex-wrap gap-1.5">
              {ISSUE_LABELS.map((l) => (
                <button
                  key={l.id || "any"}
                  type="button"
                  onClick={() => setIssueLabel(l.id)}
                  className={`px-2.5 py-1.5 rounded-[4px] border text-xs font-medium transition-colors cursor-pointer ${
                    issueLabel === l.id
                      ? "bg-[#DAFA9C]/12 border-[#DAFA9C]/60 text-[#DAFA9C]"
                      : "bg-[#141518] border-[#22242A] text-[#A8ADB6] hover:border-[#3A3E48] hover:text-[#F4F4F0]"
                  }`}
                >
                  {l.label}
                </button>
              ))}
            </div>
            <select
              aria-label="Issue language"
              value={issueLanguage}
              onChange={(e) => setIssueLanguage(e.target.value)}
              className="bg-[#141518] border border-[#2B2E36] rounded-[4px] py-2 px-3 text-xs text-[#F4F4F0] focus:outline-none focus:border-[#DAFA9C] md:w-40"
            >
              {ISSUE_LANGUAGES.map((lang) => (
                <option key={lang || "any"} value={lang}>
                  {lang || "Any language"}
                </option>
              ))}
            </select>
            {fetchingIssues && !isFetchingNextPage && <Loader2 className="w-4 h-4 animate-spin text-[#DAFA9C]" />}
          </div>

          {selectedIssueOrg && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="inline-flex items-center gap-2 px-2.5 py-1 rounded-[4px] bg-[#141518] border border-[#DAFA9C]/45 font-mono text-[#F4F4F0]">
                <span className="text-[#DAFA9C]">Org:</span> {selectedIssueOrg.name}
                <button
                  type="button"
                  onClick={() => setIssueOrgSlug("")}
                  aria-label="Show issues from all GSoC orgs"
                  className="text-[#8C929C] hover:text-[#F4F4F0] cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
              {selectedIssueOrg.ideasUrl && (
                <a
                  href={selectedIssueOrg.ideasUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[#DAFA9C] hover:underline"
                >
                  Latest ideas list <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>
          )}

          {issues.length > 0 && (
            <p className="text-xs font-mono text-[#8C929C] tabular-nums">
              {issues.length} open issues from {issueOrgCount} GSoC {issueOrgCount === 1 ? "org" : "orgs"}
            </p>
          )}

          {!enabled ? (
            <p className="text-xs text-[#8C929C] py-10 text-center">Sign in to browse GSoC issues.</p>
          ) : loadingIssues && issues.length === 0 ? (
            <div className="flex items-center gap-2 text-xs text-[#8C929C] py-10 justify-center">
              <Loader2 className="w-4 h-4 animate-spin text-[#DAFA9C]" /> Searching GSoC org repositories…
            </div>
          ) : issues.length === 0 ? (
            <div className="text-center py-14 bg-[#141518] border border-[#2B2E36] rounded-[4px]">
              <Search className="w-8 h-8 text-[#8C929C] mx-auto mb-3" />
              <h3 className="text-base font-semibold text-[#F4F4F0] mb-1">No matching issues right now</h3>
              <p className="text-xs text-[#8C929C]">
                {selectedIssueOrg && !selectedIssueOrg.github
                  ? "This org does not track issues on GitHub. Check its code host and ideas list."
                  : hasNextPage
                    ? "Try loading more orgs, another label, or any language."
                    : "Try another label or language. Many orgs also label issues differently — check their repos directly."}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
              {issues.map((issue) => (
                <div key={issue.html_url} className="flex flex-col gap-1.5">
                  {issue._gsocOrg && (
                    <span className="text-[11px] font-mono text-[#8C929C] truncate">
                      GSoC org: <span className="text-[#F4F4F0]">{issue._gsocOrg.name}</span>
                      <span className="text-[#8C929C]"> · {TIER_LABELS[issue._gsocOrg.tier]}</span>
                    </span>
                  )}
                  {renderIssue(issue)}
                </div>
              ))}
            </div>
          )}

          {hasNextPage && issues.length > 0 && (
            <div className="flex justify-center pt-4 pb-8">
              <button
                type="button"
                onClick={() => fetchNextPage()}
                disabled={isFetchingNextPage}
                className="flex items-center gap-2 px-5 py-2.5 bg-[#141518] border border-[#2B2E36] hover:border-[#3A3E48] text-[#F4F4F0] rounded-[4px] transition-colors disabled:opacity-50 text-xs font-semibold cursor-pointer min-h-[40px]"
              >
                {isFetchingNextPage ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <RefreshCw className="w-4 h-4 text-[#A8ADB6]" />
                )}
                {isFetchingNextPage ? "Loading..." : selectedIssueOrg ? "Load more issues" : "Load issues from more orgs"}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

const OrgsView = ({
  query,
  setQuery,
  tier,
  setTier,
  tierCounts,
  category,
  setCategory,
  categories,
  sort,
  setSort,
  orgs,
  limit,
  onShowMore,
  onFindIssues,
  years,
}) => (
  <div className="space-y-4">
    <div className="flex flex-col lg:flex-row lg:items-center gap-2.5">
      <div className="relative w-full lg:w-72">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#8C929C]" />
        <input
          type="text"
          aria-label="Filter GSoC organizations"
          placeholder="Search name or tech (python, rust, ml)…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="w-full bg-[#141518] border border-[#2B2E36] rounded-[4px] py-2 pl-9 pr-3 text-xs text-[#F4F4F0] focus:outline-none focus:border-[#DAFA9C] transition-colors placeholder:text-[#8C929C]"
        />
      </div>
      <div className="flex flex-wrap gap-1.5">
        {["all", ...SHOWN_TIERS].map((t) =>
          t !== "all" && !tierCounts[t] ? null : (
            <button
              key={t}
              type="button"
              onClick={() => setTier(t)}
              className={`px-2.5 py-1.5 rounded-[4px] border text-xs font-medium transition-colors cursor-pointer tabular-nums ${
                tier === t
                  ? "bg-[#DAFA9C]/12 border-[#DAFA9C]/60 text-[#DAFA9C]"
                  : "bg-[#141518] border-[#22242A] text-[#A8ADB6] hover:border-[#3A3E48] hover:text-[#F4F4F0]"
              }`}
            >
              {t === "all" ? "All" : TIER_LABELS[t]} <span className="text-[#8C929C]">{tierCounts[t] || 0}</span>
            </button>
          )
        )}
      </div>
      <div className="flex gap-2 lg:ml-auto">
        <select
          aria-label="Category"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="bg-[#141518] border border-[#2B2E36] rounded-[4px] py-2 px-3 text-xs text-[#F4F4F0] focus:outline-none focus:border-[#DAFA9C]"
        >
          <option value="">All categories</option>
          {categories.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <select
          aria-label="Sort organizations"
          value={sort}
          onChange={(e) => setSort(e.target.value)}
          className="bg-[#141518] border border-[#2B2E36] rounded-[4px] py-2 px-3 text-xs text-[#F4F4F0] focus:outline-none focus:border-[#DAFA9C]"
        >
          <option value="likelihood">Most likely</option>
          <option value="slots">Most slots</option>
          <option value="name">Name A–Z</option>
        </select>
      </div>
    </div>

    <p className="text-xs font-mono text-[#8C929C] tabular-nums">{orgs.length} organizations</p>

    {orgs.length === 0 ? (
      <div className="text-center py-14 bg-[#141518] border border-[#2B2E36] rounded-[4px]">
        <Award className="w-8 h-8 text-[#F59E0B] mx-auto mb-3" />
        <h3 className="text-base font-semibold text-[#F4F4F0] mb-1">No organizations match</h3>
        <p className="text-xs text-[#8C929C]">Try a different tech keyword or category.</p>
      </div>
    ) : (
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {orgs.slice(0, limit).map((org) => (
          <OrgCard key={org.slug} org={org} years={years} onFindIssues={onFindIssues} />
        ))}
      </div>
    )}

    {orgs.length > limit && (
      <div className="flex justify-center pt-2 pb-6">
        <button
          type="button"
          onClick={onShowMore}
          className="px-5 py-2.5 bg-[#141518] border border-[#2B2E36] hover:border-[#3A3E48] text-[#F4F4F0] rounded-[4px] transition-colors text-xs font-semibold cursor-pointer min-h-[40px]"
        >
          Show more ({orgs.length - limit} left)
        </button>
      </div>
    )}
  </div>
);

const OrgCard = ({ org, years, onFindIssues }) => {
  const [logoFailed, setLogoFailed] = useState(false);
  const chat = org.community.find((c) => /^https?:/i.test(c.url));
  const tech = [...new Set([...org.techTags, ...org.projectTechTags].map((t) => t.toLowerCase()))].slice(0, 6);

  return (
    <div className="bg-[#141518] border border-[#2B2E36] hover:border-[#3A3E48] rounded-[4px] p-4 flex flex-col justify-between gap-3 transition-colors">
      <div>
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-[6px] bg-[#F4F4F0] border border-[#2B2E36] flex items-center justify-center overflow-hidden shrink-0">
            {org.logoUrl && !logoFailed ? (
              <img
                src={org.logoUrl}
                alt=""
                loading="lazy"
                className="w-full h-full object-contain p-1"
                onError={() => setLogoFailed(true)}
              />
            ) : (
              <span className="text-sm font-bold text-[#0F0F0F]">{org.name.charAt(0)}</span>
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-2">
              <a
                href={org.gsocUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-sm font-semibold text-[#F4F4F0] hover:text-[#DAFA9C] transition-colors line-clamp-1"
                title={`${org.name} on the GSoC site`}
              >
                {org.name}
              </a>
              <span
                className={`text-[10px] font-mono uppercase tracking-wider px-1.5 py-0.5 rounded-[4px] border shrink-0 ${TIER_STYLES[org.tier]}`}
              >
                {TIER_LABELS[org.tier]}
              </span>
            </div>
            <p className="text-xs text-[#A8ADB6] mt-0.5 line-clamp-2 leading-relaxed">{org.tagline}</p>
          </div>
        </div>

        {tech.length > 0 && (
          <div className="flex flex-wrap gap-1 mt-3">
            {tech.map((t) => (
              <span
                key={t}
                className="text-[11px] font-mono px-1.5 py-0.5 rounded-[4px] bg-[#0B0C0E] border border-[#22242A] text-[#A8ADB6]"
              >
                {t}
              </span>
            ))}
          </div>
        )}

        <div className="flex items-center gap-3 mt-3 text-[11px] font-mono text-[#8C929C] tabular-nums">
          <span className="flex gap-0.5" title={`Took part in ${org.years.join(", ")}`}>
            {years.map((y) => (
              <span
                key={y}
                className={`px-1 rounded-[3px] ${org.years.includes(y) ? "bg-[#34D399]/15 text-[#34D399]" : "text-[#4A4E58]"}`}
              >
                &apos;{String(y).slice(2)}
              </span>
            ))}
          </span>
          <span title="Contributors mentored in the org's latest GSoC year">{org.recentSlots} slots</span>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 pt-2.5 border-t border-[#22242A] text-[11px] font-mono">
        {org.ideasUrl && (
          <a
            href={org.ideasUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-[#A8ADB6] hover:text-[#F4F4F0]"
          >
            <Lightbulb className="w-3 h-3" /> Ideas
          </a>
        )}
        {org.sourceCode && (
          <a
            href={org.sourceCode}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-[#A8ADB6] hover:text-[#F4F4F0]"
          >
            <Github className="w-3 h-3" /> Code
          </a>
        )}
        {chat && (
          <a
            href={chat.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-[#A8ADB6] hover:text-[#F4F4F0]"
          >
            <MessageSquare className="w-3 h-3" /> Community
          </a>
        )}
        {org.github && (
          <button
            type="button"
            onClick={() => onFindIssues(org)}
            className="ml-auto inline-flex items-center gap-1 text-[#DAFA9C] hover:underline cursor-pointer"
          >
            Find issues →
          </button>
        )}
      </div>
    </div>
  );
};

export default GsocTab;
