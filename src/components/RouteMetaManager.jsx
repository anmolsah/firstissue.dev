import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { issuePageMeta } from "../../scripts/seo/languages.mjs";
import { applyRouteSeoMeta, formatSlugTitle } from "../utils/seoMeta";
import { ALL_BADGES } from "../utils/badgeSystem";

const STATIC_ROUTE_META = {
  "/badges": {
    title: "Contribution Badges | FirstIssue.dev",
    description: "Explore the full collection of FirstIssue.dev badges and learn how to earn them through open source contributions, merged pull requests and projects.",
    canonicalPath: "/badges",
  },
  "/": {
    title: "FirstIssue.dev — Find Your First Open Source Issue",
    description:
      "Find beginner-friendly GitHub issues by language, get step-by-step setup help with FirstMate, and track your pull requests and verified contributions.",
    canonicalPath: "/",
  },
  "/explore": {
    title: "Explore Good First Issues & Community Projects | FirstIssue.dev",
    description:
      "Browse active, unclaimed beginner-friendly GitHub issues across curated repos, startup orgs, and community projects with Repo Health scores and AI Smart Match.",
    canonicalPath: "/explore",
  },
  "/firstmate": {
    title: "FirstMate AI Copilot for Open Source | FirstIssue.dev",
    description:
      "Get step-by-step AI guidance on unfamiliar codebases, Git workflows, local setup errors, and pull request reviews with FirstMate.",
    canonicalPath: "/firstmate",
  },
  "/docs": {
    title: "Open Source Contribution Docs & Guides | FirstIssue.dev",
    description:
      "Learn Git commands, GitHub issue labels, pull request etiquette, code reviews, and portfolio building for your first open-source contribution.",
    canonicalPath: "/docs",
  },
  "/getting-started": {
    title: "Getting Started with Open Source | FirstIssue.dev",
    description:
      "Step-by-step guide to finding your first GitHub issue, setting up a repo locally, and shipping your first merged pull request.",
    canonicalPath: "/getting-started",
  },
  "/contribution-book": {
    title: "Open Source Contribution Book | FirstIssue.dev",
    description:
      "Practical field guide to contributing to open source—from picking healthy repos to getting your first PR reviewed and merged.",
    canonicalPath: "/contribution-book",
  },
  "/sponsorship": {
    title: "Sponsor FirstIssue.dev | Support Open Source",
    description: "Help keep FirstIssue.dev running and issue discovery free. Individuals, founders, and organizations of every size can support new open source contributors.",
    canonicalPath: "/sponsorship",
  },
  "/support": {
    title: "Supporter Plan & Pricing ($0 Core · $9/mo) | FirstIssue.dev",
    description:
      "Core issue discovery, tracking, badges, and portfolios are free forever. Upgrade to Supporter ($9/mo) for full AI Smart Match, unlimited Contribution Kits, and diff review.",
    canonicalPath: "/support",
  },
  "/privacy": {
    title: "Privacy Policy | FirstIssue.dev",
    description:
      "How FirstIssue.dev handles your GitHub account data, preferences, and cookieless analytics.",
    canonicalPath: "/privacy",
  },
  "/terms": {
    title: "Terms of Service | FirstIssue.dev",
    description: "Terms of service for using FirstIssue.dev.",
    canonicalPath: "/terms",
  },
  // Auth-gated & utility pages — keep out of search indexes
  "/login": {
    title: "Sign In with GitHub | FirstIssue.dev",
    description: "Sign in with GitHub to sync contributions and use AI Smart Match.",
    canonicalPath: "/login",
    noindex: true,
  },
  "/profile": {
    title: "Your Profile & Proof of Work | FirstIssue.dev",
    description: "Manage your open-source stats, badges, projects, and Proof of Work.",
    canonicalPath: "/profile",
    noindex: true,
  },
  "/bookmarks": {
    title: "Saved Issue Queue | FirstIssue.dev",
    description: "Review your bookmarked GitHub issues on FirstIssue.dev.",
    canonicalPath: "/bookmarks",
    noindex: true,
  },
  "/status": {
    title: "Contribution Tracker | FirstIssue.dev",
    description: "Track your open-source pull requests, merges, and issue assignments.",
    canonicalPath: "/status",
    noindex: true,
  },
  "/test-github": {
    title: "GitHub Diagnostics | FirstIssue.dev",
    description: "Internal GitHub connection check.",
    canonicalPath: "/test-github",
    noindex: true,
  },
};

function resolveMetaForPath(pathname) {
  const clean = pathname === "/" ? "/" : pathname.replace(/\/+$/, "");

  const issueMeta = issuePageMeta(clean);
  if (issueMeta) return issueMeta;

  if (STATIC_ROUTE_META[clean]) {
    return STATIC_ROUTE_META[clean];
  }

  // Public developer profile: /u/:username
  const userMatch = clean.match(/^\/u\/([^/]+)$/);
  if (userMatch) {
    const username = decodeURIComponent(userMatch[1]);
    return {
      title: `${username} — Open Source Portfolio | FirstIssue.dev`,
      description: `Explore ${username}'s verified open-source pull requests, Proof of Work credentials, live projects, and Open Badges on FirstIssue.dev.`,
      canonicalPath: `/u/${encodeURIComponent(username)}`,
    };
  }

  // Docs article: /docs/:section/:article
  const docArticleMatch = clean.match(/^\/docs\/([^/]+)\/([^/]+)$/);
  if (docArticleMatch) {
    const section = formatSlugTitle(docArticleMatch[1]);
    const article = formatSlugTitle(docArticleMatch[2]);
    return {
      title: `${article} — ${section} | FirstIssue.dev Docs`,
      description: `Read "${article}" in the ${section} guide on FirstIssue.dev to level up your open-source contributions.`,
      canonicalPath: clean,
    };
  }

  // Docs section: /docs/:section
  const docSectionMatch = clean.match(/^\/docs\/([^/]+)$/);
  if (docSectionMatch) {
    const section = formatSlugTitle(docSectionMatch[1]);
    return {
      title: `${section} | FirstIssue.dev Docs`,
      description: `Browse ${section} articles and guides for open-source contributors on FirstIssue.dev.`,
      canonicalPath: clean,
    };
  }

  if (clean.startsWith("/verify/")) {
    return {
      title: "Badge verification | FirstIssue.dev",
      description: "Check an individual FirstIssue.dev contribution credential.",
      canonicalPath: clean,
      noindex: true,
    };
  }

  // Badge showcase: /badges/:badgeId
  const badgeMatch = clean.match(/^\/badges\/([^/]+)$/);
  const badge = badgeMatch && ALL_BADGES.find((item) => item.id === badgeMatch[1]);
  if (badge) {
    return {
      title: `${badge.name} Badge | FirstIssue.dev`,
      description: badge.criteria.narrative,
      canonicalPath: clean,
    };
  }

  // Fallback (404 or unknown route)
  return {
    title: "Page Not Found | FirstIssue.dev",
    description: "The requested page could not be found on FirstIssue.dev.",
    canonicalPath: clean,
    noindex: true,
  };
}

const RouteMetaManager = () => {
  const { pathname } = useLocation();

  useEffect(() => {
    applyRouteSeoMeta(resolveMetaForPath(pathname));
  }, [pathname]);

  return null;
};

export default RouteMetaManager;
