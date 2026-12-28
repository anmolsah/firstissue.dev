import { IMPACT_DESCRIPTION, totalImpactPoints } from "../../supabase/functions/_shared/impactScore.js";
import { loadPublicStats } from "../services/publicProfileStats";
import { useQuery } from "@tanstack/react-query";
import React, { useState } from "react";
import { useParams, Link } from "react-router-dom";
import { motion as Motion } from "framer-motion";
import {
  ShieldCheck,
  Github,
  ArrowLeft,
  Download,
  Loader2,
  Briefcase,
  GitCommit,
  Activity,
  GitMerge,
  Trophy,
  FolderGit2,
  Info,
  User,
} from "lucide-react";
import { usePublicProfileAndAttestations } from "../hooks/useProofOfWork";
import { generateResumePdf } from "../utils/generateResumePdf";
import { supabase } from "../lib/supabase";
import MetalCard from "../components/MetalCard";
import { LiveProjectCard } from "../components/ProjectsTab";
import { ProfileSocialBadges } from "../components/SocialBrandIcons";
import toast from "react-hot-toast";

const PublicProfilePage = () => {
  const { username } = useParams();
  const { data, isLoading, error, refetch } = usePublicProfileAndAttestations(username);
  const [isPdfLoading, setIsPdfLoading] = useState(false);
  const [activeTab, setActiveTab] = useState("proof-of-work");
  const [failedAvatarSrc, setFailedAvatarSrc] = useState(null);
  const handle = data?.profile?.github_username;
  const { data: ghStats, refetch: retryStats } = useQuery({
    queryKey: ["publicGitHubStats", handle],
    enabled: Boolean(handle),
    queryFn: ({ signal }) => loadPublicStats(handle, (name, options) => supabase.functions.invoke(name, options), signal),
    staleTime: 5 * 60 * 1000,
    retry: false,
  });

  const handleDownloadResume = async () => {
    if (isPdfLoading || !data) return;
    setIsPdfLoading(true);
    const loading = toast.loading("Building open-source dossier…");
    try {
      await generateResumePdf(data.profile, data.attestations || []);
      toast.success("PDF dossier downloaded!", { id: loading });
    } catch (e) {
      console.error(e);
      toast.error("Could not generate PDF dossier", { id: loading });
    } finally {
      setIsPdfLoading(false);
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-paper flex items-center justify-center pt-[68px]">
        <div className="flex flex-col items-center gap-3">
          <ShieldCheck className="w-10 h-10 text-muted" />
          <div className="h-3.5 w-32 bg-tint border border-hairline rounded-[10px]" />
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <main className="min-h-screen bg-paper flex flex-col items-center justify-center p-6 pt-[96px] text-center">
        <ShieldCheck className="w-12 h-12 text-muted mb-4" />
        <h1 className="text-2xl font-semibold text-ink mb-2">{error ? "Profile unavailable" : "Profile not found"}</h1>
        {error ? (
          <button type="button" className="text-action underline" onClick={() => refetch()}>Try again</button>
        ) : (
          <p className="text-sm text-subtle mb-6">No public profile found for @{username}.</p>
        )}
        <Link to="/" className="mt-4 inline-flex items-center gap-2 text-sm text-ink">
          <ArrowLeft className="w-4 h-4" /> Back to Home
        </Link>
      </main>
    );
  }

  const { profile, attestations, projects = [] } = data;
  const totalImpact = totalImpactPoints(attestations);
  const sample = ghStats?.period === "sample";
  const displayCount = value => !ghStats ? null : value == null ? "Unavailable" : value.toLocaleString();
  const contributorLabel = attestations.length ? "Contributor with Proof of Work" : "Open-source contributor";
  const avatarSrc =
    profile.github_avatar_url ||
    (profile.github_username ? `https://github.com/${profile.github_username}.png?size=240` : "");
  const showAvatarFallback = !avatarSrc || failedAvatarSrc === avatarSrc;
  const avatarInitials = (profile.name || profile.github_username || "")
    .trim()
    .split(/[\s_-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || "")
    .join("");

  const tabs = [
    { key: "proof-of-work", label: "Proof of Work", icon: ShieldCheck, count: attestations.length },
    { key: "projects", label: "Projects", icon: FolderGit2, count: projects.length },
  ];

  const handleTabKeyDown = (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    const current = tabs.findIndex((tab) => tab.key === activeTab);
    const next = {
      ArrowLeft: (current - 1 + tabs.length) % tabs.length,
      ArrowRight: (current + 1) % tabs.length,
      Home: 0,
      End: tabs.length - 1,
    }[e.key];
    if (next === undefined) return;

    e.preventDefault();
    setActiveTab(tabs[next].key);
    const tabButton = e.currentTarget.children[next];
    tabButton.focus();
    tabButton.scrollIntoView({ block: "nearest", inline: "nearest" });
  };

  return (
    <div className="min-h-screen bg-paper text-ink pt-[88px] sm:pt-[104px] pb-16 sm:pb-20 overflow-x-hidden">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Open to work banner */}
        {profile.open_to_work && (
          <div className="flex flex-col sm:flex-row sm:items-center gap-3 justify-between bg-surface border border-positive/40 rounded-[10px] px-4 sm:px-5 py-4 mb-5 sm:mb-6">
            <div className="min-w-0">
              <p className="text-positive font-semibold text-sm flex items-center gap-2">
                <Briefcase className="w-4 h-4 shrink-0" /> Open to engineering roles
              </p>
              {profile.open_to_work_blurb && (
                <p className="text-subtle text-sm mt-1 break-words">{profile.open_to_work_blurb}</p>
              )}
            </div>
            <a
              href={`https://github.com/${profile.github_username}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-action hover:bg-action-hover text-on-action font-semibold text-xs rounded-[10px] transition-colors whitespace-nowrap shrink-0 w-full sm:w-auto"
            >
              <Github className="w-4 h-4" /> Reach out on GitHub
            </a>
          </div>
        )}

        {/* Header / Profile Info */}
        <div className="flex flex-col md:flex-row gap-5 sm:gap-6 items-start md:items-center bg-surface border border-line rounded-[10px] p-5 sm:p-8 mb-6 sm:mb-8">
          <div className="flex items-center gap-4 md:block w-full md:w-auto">
            <div className="w-16 h-16 sm:w-24 sm:h-24 rounded-[10px] overflow-hidden border border-line bg-well shrink-0">
              {showAvatarFallback ? (
                <div
                  aria-hidden="true"
                  className="w-full h-full flex items-center justify-center bg-tint text-subtle font-semibold text-xl sm:text-2xl select-none"
                >
                  {avatarInitials || <User className="w-8 h-8 sm:w-10 sm:h-10 text-muted" />}
                </div>
              ) : (
                <img
                  loading="lazy"
                  decoding="async"
                  src={avatarSrc}
                  alt={profile.github_username}
                  onError={() => setFailedAvatarSrc(avatarSrc)}
                  className="w-full h-full object-cover"
                />
              )}
            </div>
            {/* Mobile-only name next to avatar */}
            <div className="md:hidden min-w-0 flex-1">
              <h1 className="text-xl font-bold text-ink tracking-tight break-words">
                {profile.name || profile.github_username}
              </h1>
              <p className="text-[11px] font-mono uppercase tracking-wider text-positive mt-1">
                {contributorLabel}
              </p>
            </div>
          </div>

          <div className="flex-1 min-w-0 w-full">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="hidden md:block text-3xl font-bold text-ink tracking-tight mr-1 break-words">
                {profile.name || profile.github_username}
              </h1>
              <a
                href={`https://github.com/${profile.github_username}`}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`View ${profile.github_username} on GitHub`}
                className="text-muted hover:text-ink transition-colors inline-flex items-center gap-1.5 text-xs font-mono px-2 py-1 rounded-[10px] bg-well border border-hairline hover:border-edge max-w-full"
              >
                <Github className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">@{profile.github_username}</span>
              </a>
              <ProfileSocialBadges
                linkedinUrl={profile.linkedin_url}
                twitterUrl={profile.twitter_url}
                size="sm"
              />
            </div>
            <p className="hidden md:block text-xs font-mono uppercase tracking-wider text-positive mt-2">
              {contributorLabel}
            </p>
            <p className="text-subtle text-sm mt-3 md:mt-2 max-w-2xl leading-relaxed">
              {profile.bio?.trim() ||
                ghStats?.bio?.trim() ||
                profile.open_to_work_blurb?.trim() ||
                `${profile.name || `@${profile.github_username}`} is an open-source contributor on GitHub.`}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:flex md:flex-col gap-3 w-full md:w-auto md:min-w-[210px]">
            <div className="bg-well p-4 rounded-[10px] border border-hairline relative">
              <div className="text-[11px] font-mono text-muted uppercase tracking-wider mb-1 flex items-center gap-1.5">
                Total Impact Score
                <div className="relative group/tooltip">
                  <Info
                    tabIndex={0}
                    className="w-3.5 h-3.5 text-muted hover:text-ink cursor-help transition-colors outline-none"
                  />
                  <div className="absolute bottom-full left-0 md:left-auto md:right-0 mb-2 w-60 sm:w-64 p-3 bg-tint border border-line rounded-[10px] shadow-2xl text-left opacity-0 invisible group-hover/tooltip:opacity-100 group-hover/tooltip:visible group-focus-within/tooltip:opacity-100 group-focus-within/tooltip:visible transition-all duration-200 z-50 pointer-events-none">
                    <p className="text-xs text-subtle leading-relaxed normal-case font-sans">
                      <span className="font-semibold text-ink">Impact Score</span>{" "}
                      {IMPACT_DESCRIPTION}
                    </p>
                  </div>
                </div>
              </div>
              <div className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-action">
                {totalImpact}
              </div>
            </div>
            {attestations.length > 0 && (
              <button
                type="button"
                onClick={handleDownloadResume}
                disabled={isPdfLoading}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-tint hover:bg-wash text-ink border border-line hover:border-edge rounded-[10px] transition-colors text-xs font-medium disabled:opacity-50 cursor-pointer min-h-[44px]"
              >
                {isPdfLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Download className="w-4 h-4 text-action" />
                )}
                Download PDF Résumé
              </button>
            )}
          </div>
        </div>

        {/* Stats grid */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mb-3">
          <PublicStat icon={GitMerge} label="PR proofs" value={attestations.length} />
          <PublicStat
            icon={Trophy}
            label="Total Impact"
            value={totalImpact}
            tooltip={IMPACT_DESCRIPTION}
            tooltipAlign="right"
          />
          <PublicStat
            icon={Activity}
            label={sample ? "Public events" : "Contributions"}
            value={displayCount(ghStats?.totalContributions)}
          />
          <PublicStat
            icon={GitCommit}
            label={sample ? "Sample commits" : "Commits"}
            value={displayCount(ghStats?.totalCommits)}
          />
        </div>

        <p role="status" className="mb-8 text-xs leading-relaxed text-subtle">
          Proofs and impact come from FirstIssue.dev. {ghStats?.source || "Loading GitHub activity…"}
          {ghStats?.period === "unavailable" && (
            <button type="button" className="ml-2 text-action underline" onClick={() => retryStats()}>Retry</button>
          )}
        </p>

        {/* Tab Navigation (mirrors the private Profile dashboard tabs) */}
        <div
          role="tablist"
          aria-label="Public profile sections"
          onKeyDown={handleTabKeyDown}
          className="flex gap-6 border-b border-hairline mb-6 overflow-x-auto"
        >
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                id={`public-tab-${tab.key}`}
                aria-selected={isActive}
                tabIndex={isActive ? 0 : -1}
                aria-controls={`public-panel-${tab.key}`}
                onClick={() => setActiveTab(tab.key)}
                className={`px-1 py-2.5 text-xs font-mono font-bold uppercase tracking-wider transition-colors border-b-2 -mb-[1px] flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                  isActive
                    ? "border-action text-ink"
                    : "border-transparent text-muted hover:text-ink"
                }`}
              >
                <Icon className={`w-3.5 h-3.5 ${isActive ? "text-action" : "text-muted"}`} />
                {tab.label}
                <span className="px-1.5 py-0.5 text-[10px] rounded-[3px] bg-surface border border-line text-subtle tabular-nums">
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        {activeTab === "proof-of-work" ? (
          <section
            id="public-panel-proof-of-work"
            role="tabpanel"
            aria-labelledby="public-tab-proof-of-work"
          >
            {attestations.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
                {attestations.map((attestation, index) => (
                  <Motion.div
                    key={attestation.id}
                    initial={{ opacity: 0, y: 16 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.35, delay: Math.min(index * 0.06, 0.3) }}
                    className="min-w-0"
                  >
                    <MetalCard attestation={attestation} showActions={false} />
                  </Motion.div>
                ))}
              </div>
            ) : (
              <div className="text-center py-14 sm:py-16 px-4 border border-dashed border-line rounded-[10px] bg-surface">
                <ShieldCheck className="mx-auto h-10 w-10 text-muted mb-3" />
                <h3 className="text-base font-medium text-ink mb-1.5">No credentials yet</h3>
                <p className="text-sm text-subtle max-w-sm mx-auto">
                  @{profile.github_username} hasn&apos;t verified any pull request attestations yet.
                </p>
              </div>
            )}
          </section>
        ) : (
          <section
            id="public-panel-projects"
            role="tabpanel"
            aria-labelledby="public-tab-projects"
          >
            {projects.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
                {projects.map((project, index) => (
                  <Motion.div
                    key={project.id}
                    initial={{ opacity: 0, y: 16 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.35, delay: Math.min(index * 0.06, 0.3) }}
                    className="min-w-0"
                  >
                    <LiveProjectCard project={project} isOwner={false} />
                  </Motion.div>
                ))}
              </div>
            ) : (
              <div className="text-center py-14 sm:py-16 px-4 border border-dashed border-line rounded-[10px] bg-surface">
                <FolderGit2 className="mx-auto h-10 w-10 text-muted mb-3" />
                <h3 className="text-base font-medium text-ink mb-1.5">No live projects yet</h3>
                <p className="text-sm text-subtle max-w-sm mx-auto">
                  @{profile.github_username} hasn&apos;t added any live projects yet.
                </p>
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
};

const PublicStat = ({ icon, label, value, tooltip, tooltipAlign = "center" }) => {
  const Icon = icon;
  const tooltipPosition =
    tooltipAlign === "right"
      ? "right-0 sm:right-auto sm:left-1/2 sm:-translate-x-1/2"
      : "left-1/2 -translate-x-1/2";
  return (
    <div className="bg-surface border border-line rounded-[10px] p-3.5 sm:p-4 relative min-w-0">
      <div className="w-8 h-8 rounded-[10px] bg-well border border-hairline flex items-center justify-center text-subtle mb-3">
        <Icon className="w-4 h-4" />
      </div>
      {value == null ? (
        <div className="h-7 w-16 bg-tint rounded-[10px] mb-1" />
      ) : (
        <div className={value === "Unavailable" ? "text-sm font-semibold text-subtle mb-1" : "text-xl sm:text-2xl font-bold text-ink font-mono tabular-nums mb-1 truncate"}>
          {value}
        </div>
      )}
      <div className="text-[10px] sm:text-xs text-muted font-mono uppercase tracking-wider flex items-center gap-1.5">
        <span className="truncate">{label}</span>
        {tooltip && (
          <div className="relative group/tooltip shrink-0">
            <Info
              tabIndex={0}
              className="w-3.5 h-3.5 text-muted hover:text-ink cursor-help transition-colors outline-none"
            />
            <div
              className={`absolute bottom-full ${tooltipPosition} mb-2 w-56 sm:w-64 p-3 bg-tint border border-line rounded-[10px] shadow-2xl text-left opacity-0 invisible group-hover/tooltip:opacity-100 group-hover/tooltip:visible group-focus-within/tooltip:opacity-100 group-focus-within/tooltip:visible transition-all duration-200 z-50 pointer-events-none`}
            >
              <p className="text-xs text-subtle leading-relaxed normal-case font-sans tracking-normal">
                <span className="font-semibold text-ink">Impact Score</span>{" "}
                {tooltip}
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default PublicProfilePage;
