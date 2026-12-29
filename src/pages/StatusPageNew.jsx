import { Panorama } from "../components/Valley";
import React, { useState, useEffect } from "react";
import { useNavigate, Link } from "react-router-dom";
import toast from "react-hot-toast";
import { useAuth } from "../contexts/AuthContext";
import { useSupporter } from "../contexts/SupporterContext";
import { useGitHubSync } from "../hooks/useGitHubSync";
import { getContributionStatus, getStatusConfig } from "../services/githubSync";
import { useBookmarks } from "../hooks/queries/useBookmarks";
import { useAttestations, useVerifyContribution } from "../hooks/useProofOfWork";
import { FREE_ATTESTATION_LIMIT } from "../lib/limits";
import AppSidebar from "../components/AppSidebar";
import MobileBottomNav from "../components/MobileBottomNav";
import BrandMark from "../components/BrandMark";
import {
  Clock,
  PlayCircle,
  AlertCircle,
  ExternalLink,
  TrendingUp,
  Search,
  Loader2,
  RefreshCw,
  GitPullRequest,
  GitMerge,
  XCircle,
  Github,
  Activity,
  ChevronLeft,
  ChevronRight,
  BotMessageSquare,
  ShieldCheck,
  CheckCircle2,
} from "lucide-react";
import { withUTM, extractRepo } from "../utils/utm";
import { trackIssueClick } from "../utils/analytics";

const StatusPage = () => {
  const { user, loading: authLoading } = useAuth();
  const { isSupporter } = useSupporter();
  const navigate = useNavigate();
  const [selectedStatus, setSelectedStatus] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const searchInput = React.useRef(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [verifyingId, setVerifyingId] = useState(null);
  const ITEMS_PER_PAGE = 10;

  // GitHub sync hook
  const {
    contributions,
    loading: syncLoading,
    syncing,
    lastSynced,
    syncError,
    sync,
  } = useGitHubSync(user?.id, true, { includeBadgeSignals: false });

  const hasMerged = React.useMemo(() => contributions.some(c => c.pr_status === 'merged'), [contributions]);

  // Proof of Work attestations & one-click PR verification
  const { data: attestations = [] } = useAttestations(user?.id, hasMerged);
  const verifyMutation = useVerifyContribution();

  const verifiedPrKeys = React.useMemo(() => {
    const set = new Set();
    for (const att of attestations) {
      if (att?.repo_name && att?.pr_number != null) {
        set.add(`${att.repo_name.toLowerCase()}#${att.pr_number}`);
      }
    }
    return set;
  }, [attestations]);

  const isContributionVerified = (contribution) => {
    if (contribution?.pr_url) {
      const m = contribution.pr_url.match(/github\.com\/([^/]+\/[^/]+)\/pull\/(\d+)/i);
      if (m && verifiedPrKeys.has(`${m[1].toLowerCase()}#${m[2]}`)) {
        return true;
      }
    }
    if (contribution?.github_repo_owner && contribution?.github_repo_name && contribution?.pr_number != null) {
      const key = `${contribution.github_repo_owner}/${contribution.github_repo_name}`.toLowerCase();
      if (verifiedPrKeys.has(`${key}#${contribution.pr_number}`)) {
        return true;
      }
    }
    return false;
  };

  // Bookmarks hook
  const { data: bookmarks = [], isLoading: bookmarksLoading } = useBookmarks(user?.id);

  const loading = syncLoading || bookmarksLoading;

  const statusOptions = [
    {
      value: "all",
      label: "All",
      icon: Activity,
      color: "text-action",
      bg: "bg-action/15",
    },
    {
      value: "saved",
      label: "Saved",
      icon: Clock,
      color: "text-subtle",
      bg: "bg-wash",
    },
    {
      value: "applied",
      label: "Applied",
      icon: AlertCircle,
      color: "text-warning",
      bg: "bg-warning/15",
    },
    {
      value: "in_progress",
      label: "In Progress",
      icon: PlayCircle,
      color: "text-action",
      bg: "bg-action/15",
    },
    {
      value: "merged",
      label: "Merged",
      icon: GitMerge,
      color: "text-positive",
      bg: "bg-positive/15",
    },
    {
      value: "closed",
      label: "Closed",
      icon: XCircle,
      color: "text-danger",
      bg: "bg-danger/15",
    },
  ];

  useEffect(() => {
    if (authLoading) return;

    if (!user) {
      navigate("/login");
    }
  }, [user, authLoading, navigate]);

  // Combine contributions and bookmarks
  const allItems = React.useMemo(() => {
    const bookmarkedContributions = bookmarks.map((b) => ({
      ...b,
      id: b.id,
      issue_title: b.title,
      github_repo_name: b.repo_name?.split("/")?.[1] || b.repo_name,
      github_repo_owner: b.repo_name?.split("/")?.[0] || "",
      is_bookmark: true,
      status: b.status || "saved",
      created_at: b.created_at,
    }));

    const contributionUrls = new Set(contributions.map((c) => c.issue_url));
    const uniqueBookmarks = bookmarkedContributions.filter(
      (b) => !contributionUrls.has(b.issue_url),
    );

    return [...contributions, ...uniqueBookmarks].sort(
      (a, b) =>
        new Date(b.created_at || b.pr_created_at) -
        new Date(a.created_at || a.pr_created_at),
    );
  }, [contributions, bookmarks]);

  const stats = React.useMemo(() => {
    const s = {
      total: allItems.length,
      saved: 0,
      applied: 0,
      in_progress: 0,
      merged: 0,
      closed: 0,
    };

    allItems.forEach((item) => {
      const status = item.is_bookmark ? item.status : getContributionStatus(item);
      if (s[status] !== undefined) {
        s[status]++;
      }
    });

    return s;
  }, [allItems]);

  const deferredSearch = React.useDeferredValue(searchQuery);
  const filteredContributions = React.useMemo(() => {
    let filtered = allItems;

    if (selectedStatus !== "all") {
      filtered = filtered.filter((item) => {
        const status = item.is_bookmark ? item.status : getContributionStatus(item);
        return status === selectedStatus;
      });
    }

    if (deferredSearch) {
      const q = deferredSearch.toLowerCase();
      filtered = filtered.filter(
        (c) =>
          c.issue_title?.toLowerCase().includes(q) ||
          c.github_repo_name?.toLowerCase().includes(q) ||
          c.github_repo_owner?.toLowerCase().includes(q),
      );
    }

    return filtered;
  }, [allItems, selectedStatus, deferredSearch]);

  const formatDate = (dateString) => {
    if (!dateString) return "N/A";
    const date = new Date(dateString);
    const now = new Date();
    const diffMs = now - date;
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return "just now";
    if (diffMins < 60) return `${diffMins} min${diffMins !== 1 ? "s" : ""} ago`;
    if (diffHours < 24)
      return `${diffHours} hour${diffHours !== 1 ? "s" : ""} ago`;
    if (diffDays < 7) return `${diffDays} day${diffDays !== 1 ? "s" : ""} ago`;

    return date.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  };

  const handleSync = async () => {
    // React Query renders the error with a retry action below.
    await sync().catch(() => {});
  };

  const handleVerifyPR = async (contribution) => {
    if (!contribution?.pr_url || verifyingId) return;

    const githubUsername =
      user?.user_metadata?.user_name ||
      user?.user_metadata?.preferred_username ||
      user?.identities?.[0]?.identity_data?.user_name;

    if (!githubUsername) {
      toast.error("Could not resolve your GitHub username. Please reconnect GitHub.");
      return;
    }

    if (!isSupporter && attestations.length >= FREE_ATTESTATION_LIMIT) {
      toast.error(
        `Core tier is limited to ${FREE_ATTESTATION_LIMIT} Proofs of Work. Upgrade to Supporter for unlimited attestations.`,
        { duration: 5000 },
      );
      return;
    }

    setVerifyingId(contribution.id);
    const loadingToast = toast.loading("Verifying merged PR via GitHub API...");
    try {
      await verifyMutation.mutateAsync({
        prUrl: contribution.pr_url,
        userId: user?.id,
        githubUsername,
      });
      toast.success("PR verified! SHA-256 Proof of Work saved to your profile.", {
        id: loadingToast,
      });
    } catch (err) {
      console.error("Failed to verify PR:", err);
      toast.error(err.message || "Failed to verify pull request", {
        id: loadingToast,
      });
    } finally {
      setVerifyingId(null);
    }
  };

  const handleAskFirstMate = (contribution, status) => {
    const repo =
      contribution.github_repo_owner && contribution.github_repo_name
        ? `${contribution.github_repo_owner}/${contribution.github_repo_name}`
        : extractRepo(contribution.issue_url || contribution.pr_url || "") || "";
    navigate("/firstmate", {
      state: {
        issueContext: {
          repo,
          issueNumber: contribution.github_issue_number || null,
          issueTitle: contribution.issue_title || contribution.title || "",
          issueUrl: contribution.issue_url || "",
          prUrl: contribution.pr_url || "",
          prStatus: status || "",
          language: contribution.language || "",
          source: "status",
        },
      },
    });
  };

  useEffect(() => {
    setCurrentPage(1);
  }, [selectedStatus, searchQuery]);

  if (loading) {
    return (
      <div className="flex bg-paper min-h-screen items-center justify-center">
        <Loader2 className="w-7 h-7 text-action animate-spin" />
        <span className="ml-3 text-subtle text-xs font-mono">Loading contributions...</span>
      </div>
    );
  }

  const successRate =
    stats.total > 0 ? Math.round((stats.merged / stats.total) * 100) : 0;
  const statusLabel = selectedStatus.replace("_", " ");
  // The search hides everything, although the chosen status has contributions.
  const isSearchEmpty =
    Boolean(deferredSearch) &&
    (selectedStatus === "all" ? stats.total : stats[selectedStatus]) > 0;

  const totalPages = Math.max(
    1,
    Math.ceil(filteredContributions.length / ITEMS_PER_PAGE),
  );
  const safePage = Math.min(currentPage, totalPages);
  const startIndex = (safePage - 1) * ITEMS_PER_PAGE;
  const paginatedContributions = filteredContributions.slice(
    startIndex,
    startIndex + ITEMS_PER_PAGE,
  );

  const getPageNumbers = () => {
    const pages = [];
    const maxVisible = 5;
    let start = Math.max(1, safePage - Math.floor(maxVisible / 2));
    const end = Math.min(totalPages, start + maxVisible - 1);
    start = Math.max(1, end - maxVisible + 1);
    for (let i = start; i <= end; i++) {
      pages.push(i);
    }
    return pages;
  };
  const pageNumbers = getPageNumbers();

  return (
    <div className="flex bg-paper min-h-screen text-ink font-sans">
      <AppSidebar />

      <main className="flex-1 min-w-0 pb-20 lg:pb-0">
        {/* Top Header */}
        <header className="h-14 sm:h-16 border-b border-hairline bg-paper/95 backdrop-blur-sm sticky top-0 z-10 flex items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex items-center gap-3 flex-1 max-w-xl">
            <Link
              to="/"
              className="lg:hidden shrink-0"
              aria-label="FirstIssue.dev home"
            >
              <BrandMark size="sm" />
            </Link>
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted pointer-events-none" />
              <input
                ref={searchInput}
                type="text"
                aria-label="Search tracked contributions"
                placeholder="Search contributions by title or repo..."
                className="w-full bg-surface border border-line rounded-[10px] py-2 pl-9 pr-4 text-xs text-ink focus:outline-none focus:border-action transition-colors placeholder:text-muted"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
          </div>

          <div className="flex items-center gap-3 pl-3 border-l border-hairline shrink-0">
            <div className="text-right hidden sm:block">
              <p className="text-xs font-semibold text-ink leading-tight">
                {user?.user_metadata?.user_name ||
                  user?.email?.split("@")[0] ||
                  "User"}
              </p>
            </div>
            <div className="w-8 h-8 rounded-[10px] border border-line bg-surface overflow-hidden flex items-center justify-center shrink-0">
              <img
                src={
                  user?.user_metadata?.avatar_url ||
                  `https://ui-avatars.com/api/?name=${user?.email || "User"}`
                }
                alt="Avatar"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </header>

        {/* Content Body */}
        <div className="p-4 sm:p-6 lg:p-8 max-w-5xl pb-24 lg:pb-8">
          {/* Sync Status Bar */}
          <div className="bg-surface rounded-[10px] p-4 border border-line mb-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-[10px] bg-well border border-line flex items-center justify-center text-subtle shrink-0">
                <Github className="w-4 h-4" />
              </div>
              <div>
                <p className="text-xs font-mono font-bold text-ink uppercase tracking-wider">
                  GitHub Contribution Pipeline
                </p>
                <p className="text-[11px] text-muted font-mono mt-0.5 tabular-nums">
                  {lastSynced
                    ? `Last synced ${formatDate(lastSynced)}`
                    : "Not synced yet"}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleSync}
              disabled={syncing}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-action hover:bg-action-hover text-on-action rounded-[10px] font-semibold text-xs transition-colors disabled:opacity-50 disabled:cursor-not-allowed w-full sm:w-auto cursor-pointer"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${syncing ? "animate-spin" : ""}`}
              />
              {syncing ? "Syncing..." : "Sync Now"}
            </button>
          </div>

          {syncError && (
            <div
              role="alert"
              className="bg-surface border border-danger/40 rounded-[10px] p-4 mb-6"
            >
              <div className="flex flex-col sm:flex-row items-start justify-between gap-4">
                <div className="flex-1">
                  <p className="font-semibold text-danger text-sm mb-1">
                    Sync Error
                  </p>
                  <p className="text-xs text-ink/90 leading-relaxed">
                    {syncError}
                  </p>
                  {/token|reconnect/i.test(syncError) && (
                    <p className="text-[11px] text-muted mt-1 leading-normal">
                      Your GitHub connection may have expired or lacks required permissions.
                    </p>
                  )}
                </div>
                {/token|reconnect/i.test(syncError) && (
                  <button
                    type="button"
                    onClick={() => {
                      window.location.href = `${window.location.origin}/login`;
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-danger/10 hover:bg-danger/20 border border-danger/40 text-danger rounded-[10px] text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Github className="w-3.5 h-3.5" />
                    Reconnect GitHub
                  </button>
                )}
              </div>
            </div>
          )}

          <Panorama cls="mb-6">
            <h1>Contribution status</h1>
            <p>Follow your issues from the first commit to a merged pull request.</p>
          </Panorama>
          {/* Progress Card */}
          <div className="bg-surface rounded-[10px] p-5 sm:p-6 border border-line mb-6">
            <div className="flex items-start justify-between mb-4">
              <div>
              <h2 className="text-2xl font-bold mb-1">Your progress</h2>
                <p className="text-xs text-subtle tabular-nums">
                  {stats.merged || 0} merged out of {stats.total} tracked contributions
                </p>
              </div>
              <div className="text-right">
                <div className="text-3xl font-bold text-ink font-mono leading-none mb-1.5 tabular-nums">
                  {successRate}%
                </div>
                <div className="flex items-center justify-end text-muted text-[11px] font-mono uppercase font-semibold tracking-wider gap-1.5">
                  <TrendingUp className="w-3.5 h-3.5 text-positive" />
                  Merge Rate
                </div>
              </div>
            </div>
            <div className="w-full bg-well rounded-[5px] h-2 border border-hairline overflow-hidden">
              <div
                className="bg-action h-full transition-all duration-500"
                style={{ width: `${successRate}%` }}
              />
            </div>
          </div>

          {/* Stats Row */}
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3 sm:gap-4 mb-6">
            {statusOptions
              .slice(1)
              .map(({ value, label, icon, color, bg }) => {
                const Icon = icon;
                const count = stats[value] || 0;
                const isActive = selectedStatus === value;
                return (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() =>
                      setSelectedStatus(
                        selectedStatus === value ? "all" : value,
                      )
                    }
                    className={`text-left rounded-[10px] p-4 border transition-colors cursor-pointer ${
                      isActive
                        ? "bg-tint border-action"
                        : "bg-surface border-line hover:border-edge hover:bg-tint"
                    }`}
                  >
                    <div
                      className={`w-7 h-7 rounded-[10px] ${bg} border border-line flex items-center justify-center mb-3`}
                    >
                      <Icon className={`w-3.5 h-3.5 ${color}`} />
                    </div>
                    <p className="text-muted text-[11px] font-mono font-semibold uppercase tracking-wider mb-1 truncate">
                      {label}
                    </p>
                    <span className="text-2xl font-bold text-ink font-mono leading-none tabular-nums">
                      {count}
                    </span>
                  </button>
                );
              })}
          </div>

          {/* Filter Tabs */}
          <div className="flex items-center gap-2 mb-6 overflow-x-auto pb-2 scrollbar-hide -mx-4 px-4 sm:mx-0 sm:px-0">
            {statusOptions.map(({ value, label, icon: Icon, color }) => {
              const count = value === "all" ? stats.total : stats[value] || 0;
              const isActive = selectedStatus === value;
              return (
                <button
                  key={value}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => setSelectedStatus(value)}
                  className={`flex items-center gap-2 px-3 py-1.5 rounded-[10px] text-xs font-medium transition-colors border whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? "bg-tint text-ink border-action"
                      : "bg-surface text-subtle hover:text-ink border-line hover:border-edge"
                  }`}
                >
                  {Icon && (
                    <Icon
                      className={`w-3.5 h-3.5 ${isActive ? "text-action" : color}`}
                    />
                  )}
                  <span>{label}</span>
                  <span
                    className={`px-1.5 py-0.5 rounded-[5px] font-mono text-[11px] font-semibold border tabular-nums ${
                      isActive
                        ? "bg-action/15 text-action border-action/30"
                        : "bg-well text-muted border-hairline"
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Contributions List */}
          {filteredContributions.length === 0 ? (
            <div className="text-center py-12 sm:py-16 bg-surface rounded-[10px] border border-line px-4">
              <div className="w-10 h-10 rounded-[10px] bg-well border border-line flex items-center justify-center mx-auto mb-4 text-muted">
                <Github className="w-5 h-5" />
              </div>
              <h2 className="text-sm font-semibold text-ink mb-2">
                {isSearchEmpty
                  ? "No matching contributions"
                  : selectedStatus === "all"
                    ? "No contributions yet"
                    : `No ${statusLabel} contributions`}
              </h2>
              <p className="text-xs text-muted mb-6 max-w-xs mx-auto leading-relaxed">
                {isSearchEmpty
                  ? `None of your ${selectedStatus === "all" ? "" : `${statusLabel} `}contributions match your search.`
                  : selectedStatus === "all"
                    ? "Start contributing to open source projects and they will appear here automatically."
                    : `You don't have any ${statusLabel} contributions yet.`}
              </p>
              <button
                type="button"
                onClick={() => {
                  if (isSearchEmpty) {
                    setSearchQuery("");
                    searchInput.current?.focus();
                  } else {
                    navigate("/explore");
                  }
                }}
                className="px-4 py-2 bg-action text-on-action hover:bg-action-hover rounded-[10px] text-xs font-semibold transition-colors cursor-pointer"
              >
                {isSearchEmpty ? "Clear search" : "Explore Issues"}
              </button>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between mb-3">
                <p className="text-xs text-muted font-mono tabular-nums">
                  Showing {startIndex + 1}–
                  {Math.min(
                    startIndex + ITEMS_PER_PAGE,
                    filteredContributions.length,
                  )}{" "}
                  of {filteredContributions.length}
                </p>
              </div>

              <div className="space-y-3">
                {paginatedContributions.map((item) => {
                  const status = item.is_bookmark
                    ? item.status
                    : getContributionStatus(item);
                  const statusConfig = getStatusConfig(status);

                  return (
                    <ContributionCard
                      key={item.id}
                      contribution={item}
                      status={status}
                      statusConfig={statusConfig}
                      formatDate={formatDate}
                      isVerified={isContributionVerified(item)}
                      isVerifying={verifyingId === item.id}
                      onVerifyPR={() => handleVerifyPR(item)}
                      onAskFirstMate={() => handleAskFirstMate(item, status)}
                    />
                  );
                })}
              </div>

              {/* Pagination Controls */}
              {totalPages > 1 && (
                <div className="flex items-center justify-center gap-1.5 mt-6 pt-6 border-t border-hairline">
                  <button
                    type="button"
                    aria-label="Previous page"
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    disabled={safePage === 1}
                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-[10px] text-xs font-medium transition-colors border border-line bg-surface text-subtle hover:text-ink hover:border-edge disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Prev</span>
                  </button>

                  {pageNumbers[0] > 1 && (
                    <>
                      <button
                        type="button"
                        onClick={() => setCurrentPage(1)}
                        className="w-8 h-8 flex items-center justify-center rounded-[10px] text-xs font-mono font-bold transition-colors border border-line bg-surface text-subtle hover:text-ink hover:border-edge cursor-pointer"
                      >
                        1
                      </button>
                      {pageNumbers[0] > 2 && (
                        <span className="w-8 h-8 flex items-center justify-center text-xs text-muted font-mono">
                          …
                        </span>
                      )}
                    </>
                  )}

                  {pageNumbers.map((page) => (
                    <button
                      key={page}
                      type="button"
                      aria-current={page === safePage ? "page" : undefined}
                      onClick={() => setCurrentPage(page)}
                      className={`w-8 h-8 flex items-center justify-center rounded-[10px] text-xs font-mono font-bold transition-colors border tabular-nums cursor-pointer ${
                        page === safePage
                          ? "bg-action text-on-action border-action"
                          : "border-line bg-surface text-subtle hover:text-ink hover:border-edge"
                      }`}
                    >
                      {page}
                    </button>
                  ))}

                  {pageNumbers[pageNumbers.length - 1] < totalPages && (
                    <>
                      {pageNumbers[pageNumbers.length - 1] <
                        totalPages - 1 && (
                        <span className="w-8 h-8 flex items-center justify-center text-xs text-muted font-mono">
                          …
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => setCurrentPage(totalPages)}
                        className="w-8 h-8 flex items-center justify-center rounded-[10px] text-xs font-mono font-bold transition-colors border border-line bg-surface text-subtle hover:text-ink hover:border-edge cursor-pointer"
                      >
                        {totalPages}
                      </button>
                    </>
                  )}

                  <button
                    type="button"
                    aria-label="Next page"
                    onClick={() =>
                      setCurrentPage((p) => Math.min(totalPages, p + 1))
                    }
                    disabled={safePage === totalPages}
                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-[10px] text-xs font-medium transition-colors border border-line bg-surface text-subtle hover:text-ink hover:border-edge disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <span className="hidden sm:inline">Next</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </main>

      <MobileBottomNav />
    </div>
  );
};

/* --- Sub Components --- */

const ContributionCard = ({
  contribution,
  status,
  statusConfig,
  formatDate,
  isVerified,
  isVerifying,
  onVerifyPR,
  onAskFirstMate,
}) => {
  const StatusIcon =
    status === "saved"
      ? Clock
      : status === "applied"
        ? AlertCircle
        : status === "in_progress"
          ? PlayCircle
          : status === "merged"
            ? GitMerge
            : XCircle;

  return (
    <div className="bg-surface rounded-[10px] p-4 sm:p-5 border border-line hover:border-edge transition-colors">
      <div className="flex flex-col sm:flex-row sm:items-start gap-4">
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2 mb-2">
            <span className="text-xs font-mono font-bold text-subtle truncate max-w-[180px] sm:max-w-none">
              {contribution.github_repo_owner}/{contribution.github_repo_name}
            </span>
            {contribution.language && (
              <span className="px-1.5 py-0.5 text-[11px] font-mono font-medium bg-well text-subtle rounded-[10px] border border-hairline">
                {contribution.language}
              </span>
            )}
            <div
              className={`inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-mono font-semibold uppercase tracking-wider rounded-[10px] border border-line ${statusConfig.bg} ${statusConfig.color}`}
            >
              <StatusIcon className="w-3 h-3" />
              <span>{statusConfig.label}</span>
            </div>
          </div>

          <h2 className="text-sm sm:text-base text-ink font-semibold mb-2 line-clamp-2">
            {contribution.issue_title}
          </h2>

          <div className="flex flex-wrap items-center gap-3 sm:gap-4 text-[11px] sm:text-xs text-muted font-mono tabular-nums">
            {contribution.is_assigned && (
              <div className="flex items-center gap-1.5">
                <AlertCircle className="w-3.5 h-3.5 text-muted" />
                <span>Assigned {formatDate(contribution.assigned_at)}</span>
              </div>
            )}
            {contribution.pr_created_at && (
              <div className="flex items-center gap-1.5">
                <GitPullRequest className="w-3.5 h-3.5 text-muted" />
                <span>PR opened {formatDate(contribution.pr_created_at)}</span>
              </div>
            )}
            {contribution.pr_merged_at && (
              <div className="flex items-center gap-1.5 text-positive font-medium">
                <GitMerge className="w-3.5 h-3.5 text-positive" />
                <span>Merged {formatDate(contribution.pr_merged_at)}</span>
              </div>
            )}
          </div>
        </div>

        {/* Actions */}
        <div className="flex flex-wrap items-center gap-1.5 self-end sm:self-auto pt-2 sm:pt-0 border-t border-hairline sm:border-0 w-full sm:w-auto justify-end">
          {status === "merged" && contribution.pr_url && (
            isVerified ? (
              <Link
                to="/profile"
                title="View SHA-256 Proof of Work on your profile"
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[10px] bg-positive/10 border border-positive/35 text-positive hover:bg-positive/15 transition-colors text-xs font-mono font-semibold whitespace-nowrap"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Verified</span>
              </Link>
            ) : (
              <button
                type="button"
                onClick={onVerifyPR}
                disabled={isVerifying}
                title="Verify this merged PR and generate a SHA-256 Proof of Work card"
                aria-label={`Verify pull request for ${contribution.issue_title}`}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[10px] bg-action hover:bg-action-hover text-on-action transition-colors text-xs font-semibold disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
              >
                {isVerifying ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Verifying...</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>Verify PR</span>
                  </>
                )}
              </button>
            )
          )}
          <button
            type="button"
            onClick={onAskFirstMate}
            title="Stuck on Git, CI, or review? Ask FirstMate with this context"
            aria-label={`Ask FirstMate about ${contribution.issue_title}`}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[10px] bg-well border border-line text-subtle hover:border-action/60 hover:text-action transition-colors text-xs font-medium cursor-pointer whitespace-nowrap"
          >
            <BotMessageSquare className="w-3.5 h-3.5" />
            <span>Ask FirstMate</span>
          </button>
          {contribution.pr_url && (
            <a
              href={contribution.pr_url}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`View pull request for ${contribution.issue_title}`}
              className="p-2 text-muted hover:text-ink transition-colors rounded-[10px] hover:bg-wash border border-transparent hover:border-line"
              title="View Pull Request"
            >
              <GitPullRequest className="w-4 h-4" />
            </a>
          )}
          <a
            href={withUTM(contribution.issue_url, {
              medium: "status",
              content: "contribution_link",
            })}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`View issue ${contribution.issue_title} on GitHub`}
            className="p-2 text-muted hover:text-action transition-colors rounded-[10px] hover:bg-wash border border-transparent hover:border-line"
            title="View Issue"
            onClick={() =>
              trackIssueClick({
                issueUrl: contribution.issue_url,
                source: "status",
                repo: extractRepo(contribution.issue_url),
                action: "external_link",
              })
            }
          >
            <ExternalLink className="w-4 h-4" />
          </a>
        </div>
      </div>
    </div>
  );
};

export default StatusPage;
