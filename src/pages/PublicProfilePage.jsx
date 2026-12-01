import React, { useState, useEffect } from "react";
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
  const { data, isLoading, error } = usePublicProfileAndAttestations(username);
  const [isPdfLoading, setIsPdfLoading] = useState(false);
  const [ghStats, setGhStats] = useState(null);
  const [activeTab, setActiveTab] = useState("proof-of-work");

  // Live GitHub all-time contribution totals (account creation through today).
  // Strategy: edge function -> GraphQL (client token) -> REST events API -> graceful zeros.
  useEffect(() => {
    if (!username) return;
    let cancelled = false;

    (async () => {
      let stats = null;

      try {
        const { data: res, error: fnErr } = await supabase.functions.invoke("github-data", {
          body: { action: "contributionStats", username },
        });
        if (!fnErr && res?.stats) stats = res.stats;
      } catch {
        /* edge function unavailable — fall through */
      }

      if (!stats) {
        const clientToken = import.meta.env.VITE_GITHUB_TOKEN;
        if (clientToken) {
          try {
            const headers = {
              Authorization: `Bearer ${clientToken}`,
              "Content-Type": "application/json",
            };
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
            const res = await fetch("https://api.github.com/graphql", {
              method: "POST",
              headers,
              body: JSON.stringify({ query: yearsQuery, variables: { login: username } }),
            });
            if (res.ok) {
              const json = await res.json();
              const ghUser = json?.data?.user;
              const cc = ghUser?.contributionsCollection;
              if (cc) {
                const years = Array.isArray(cc.contributionYears)
                  ? cc.contributionYears.filter((y) => typeof y === "number")
                  : [];
                let totalContributions = cc.contributionCalendar?.totalContributions || 0;
                let totalCommits = cc.totalCommitContributions || 0;
                let totalPRs = cc.totalPullRequestContributions || 0;

                if (years.length > 0) {
                  const now = new Date();
                  const currentYear = now.getUTCFullYear();
                  const nowIso = now.toISOString();
                  const yearSelections = years.map((yr) => {
                    const from = `${yr}-01-01T00:00:00Z`;
                    const to = yr >= currentYear ? nowIso : `${yr}-12-31T23:59:59Z`;
                    return `y${yr}: contributionsCollection(from:"${from}", to:"${to}"){
                      totalCommitContributions
                      totalPullRequestContributions
                      contributionCalendar{ totalContributions }
                    }`;
                  });
                  const allTimeQuery = `query($login:String!){
                    user(login:$login){
                      ${yearSelections.join("\n")}
                    }
                  }`;
                  const allTimeRes = await fetch("https://api.github.com/graphql", {
                    method: "POST",
                    headers,
                    body: JSON.stringify({ query: allTimeQuery, variables: { login: username } }),
                  });
                  if (allTimeRes.ok) {
                    const allTimeJson = await allTimeRes.json();
                    const userData = allTimeJson?.data?.user;
                    if (userData) {
                      let sumContributions = 0;
                      let sumCommits = 0;
                      let sumPRs = 0;
                      for (const yr of years) {
                        const slice = userData[`y${yr}`];
                        if (!slice) continue;
                        sumContributions += slice.contributionCalendar?.totalContributions || 0;
                        sumCommits += slice.totalCommitContributions || 0;
                        sumPRs += slice.totalPullRequestContributions || 0;
                      }
                      totalContributions = sumContributions;
                      totalCommits = sumCommits;
                      totalPRs = sumPRs;
                    }
                  }
                }

                stats = {
                  totalContributions,
                  totalCommits,
                  totalPRs,
                  bio: typeof ghUser?.bio === "string" ? ghUser.bio.trim() : "",
                };
              }
            }
          } catch {
            /* GraphQL fallback failed — fall through */
          }
        }
      }

      if (!stats) {
        try {
          let totalCommits = 0;
          let totalPRs = 0;
          let totalContributions = 0;
          const headers = { Accept: "application/vnd.github.v3+json" };
          for (let page = 1; page <= 3; page++) {
            const res = await fetch(
              `https://api.github.com/users/${username}/events/public?per_page=100&page=${page}`,
              { headers }
            );
            if (!res.ok) break;
            const events = await res.json();
            if (!Array.isArray(events) || events.length === 0) break;
            for (const ev of events) {
              if (ev.type === "PushEvent") {
                const commitCount = ev.payload?.commits?.length || 0;
                totalCommits += commitCount;
                totalContributions += commitCount;
              } else if (ev.type === "PullRequestEvent") {
                totalPRs += 1;
                totalContributions += 1;
              } else if (
                ev.type === "IssuesEvent" ||
                ev.type === "IssueCommentEvent" ||
                ev.type === "PullRequestReviewEvent" ||
                ev.type === "CreateEvent"
              ) {
                totalContributions += 1;
              }
            }
          }
          if (totalContributions > 0) {
            stats = { totalContributions, totalCommits, totalPRs };
          }
        } catch {
          /* REST fallback failed — fall through */
        }
      }

      if (!cancelled) {
        setGhStats(stats || { totalContributions: 0, totalCommits: 0, totalPRs: 0 });
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [username]);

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
      <div className="min-h-screen bg-[#0F0F0F] flex items-center justify-center pt-[68px]">
        <div className="flex flex-col items-center gap-3">
          <ShieldCheck className="w-10 h-10 text-[#8C929C]" />
          <div className="h-3.5 w-32 bg-[#17181B] border border-[#22242A] rounded-[4px]" />
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen bg-[#0F0F0F] flex flex-col items-center justify-center p-6 pt-[96px]">
        <ShieldCheck className="w-12 h-12 text-[#8C929C] mb-4" />
        <h1 className="text-2xl font-semibold text-[#F4F4F0] mb-2">Profile Not Found</h1>
        <p className="text-sm text-[#A8ADB6] mb-6 text-center max-w-md">
          No public profile or verified Proof of Work records were found for GitHub user{" "}
          <strong className="font-mono text-[#F4F4F0]">@{username}</strong>.
        </p>
        <Link
          to="/"
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#141518] text-[#F4F4F0] border border-[#2B2E36] hover:border-[#3A3E48] rounded-[4px] transition-colors text-sm font-medium"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Home
        </Link>
      </div>
    );
  }

  const { profile, attestations, projects = [] } = data;
  const totalImpact = attestations.reduce((acc, curr) => acc + (curr.impact_score || 0), 0);

  const tabs = [
    { key: "proof-of-work", label: "Proof of Work", icon: ShieldCheck, count: attestations.length },
    { key: "projects", label: "Projects", icon: FolderGit2, count: projects.length },
  ];

  return (
    <div className="min-h-screen bg-[#0F0F0F] text-[#F4F4F0] pt-[88px] sm:pt-[104px] pb-16 sm:pb-20 overflow-x-hidden">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Open to work banner */}
        {profile.open_to_work && (
          <div className="flex flex-col sm:flex-row sm:items-center gap-3 justify-between bg-[#141518] border border-[#34D399]/40 rounded-[4px] px-4 sm:px-5 py-4 mb-5 sm:mb-6">
            <div className="min-w-0">
              <p className="text-[#34D399] font-semibold text-sm flex items-center gap-2">
                <Briefcase className="w-4 h-4 shrink-0" /> Open to engineering roles
              </p>
              {profile.open_to_work_blurb && (
                <p className="text-[#A8ADB6] text-sm mt-1 break-words">{profile.open_to_work_blurb}</p>
              )}
            </div>
            <a
              href={`https://github.com/${profile.github_username}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-[#DAFA9C] hover:bg-[#C7F275] text-[#0F0F0F] font-semibold text-xs rounded-[4px] transition-colors whitespace-nowrap shrink-0 w-full sm:w-auto"
            >
              <Github className="w-4 h-4" /> Reach out on GitHub
            </a>
          </div>
        )}

        {/* Header / Profile Info */}
        <div className="flex flex-col md:flex-row gap-5 sm:gap-6 items-start md:items-center bg-[#141518] border border-[#2B2E36] rounded-[4px] p-5 sm:p-8 mb-6 sm:mb-8">
          <div className="flex items-center gap-4 md:block w-full md:w-auto">
            <div className="w-16 h-16 sm:w-24 sm:h-24 rounded-[4px] overflow-hidden border border-[#2B2E36] bg-[#0B0C0E] shrink-0">
              <img
                src={profile.github_avatar_url || `https://github.com/${profile.github_username}.png`}
                alt={profile.github_username}
                className="w-full h-full object-cover"
              />
            </div>
            {/* Mobile-only name next to avatar */}
            <div className="md:hidden min-w-0 flex-1">
              <h1 className="text-xl font-bold text-[#F4F4F0] tracking-tight break-words">
                {profile.name || profile.github_username}
              </h1>
              <p className="text-[11px] font-mono uppercase tracking-wider text-[#34D399] mt-1">
                Verified Open-Source Contributor
              </p>
            </div>
          </div>

          <div className="flex-1 min-w-0 w-full">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="hidden md:block text-3xl font-bold text-[#F4F4F0] tracking-tight mr-1 break-words">
                {profile.name || profile.github_username}
              </h1>
              <a
                href={`https://github.com/${profile.github_username}`}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`View ${profile.github_username} on GitHub`}
                className="text-[#8C929C] hover:text-[#F4F4F0] transition-colors inline-flex items-center gap-1.5 text-xs font-mono px-2 py-1 rounded-[4px] bg-[#0B0C0E] border border-[#22242A] hover:border-[#3A3E48] max-w-full"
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
            <p className="hidden md:block text-xs font-mono uppercase tracking-wider text-[#34D399] mt-2">
              Verified Open-Source Contributor
            </p>
            <p className="text-[#A8ADB6] text-sm mt-3 md:mt-2 max-w-2xl leading-relaxed">
              {profile.bio?.trim() ||
                ghStats?.bio?.trim() ||
                profile.open_to_work_blurb?.trim() ||
                `${profile.name || `@${profile.github_username}`} is an open-source contributor building public projects and shipping verified pull requests on GitHub.`}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:flex md:flex-col gap-3 w-full md:w-auto md:min-w-[210px]">
            <div className="bg-[#0B0C0E] p-4 rounded-[4px] border border-[#22242A] relative">
              <div className="text-[11px] font-mono text-[#8C929C] uppercase tracking-wider mb-1 flex items-center gap-1.5">
                Total Impact Score
                <div className="relative group/tooltip">
                  <Info
                    tabIndex={0}
                    className="w-3.5 h-3.5 text-[#8C929C] hover:text-[#F4F4F0] cursor-help transition-colors outline-none"
                  />
                  <div className="absolute bottom-full left-0 md:left-auto md:right-0 mb-2 w-60 sm:w-64 p-3 bg-[#17181B] border border-[#2B2E36] rounded-[4px] shadow-2xl text-left opacity-0 invisible group-hover/tooltip:opacity-100 group-hover/tooltip:visible group-focus-within/tooltip:opacity-100 group-focus-within/tooltip:visible transition-all duration-200 z-50 pointer-events-none">
                    <p className="text-xs text-[#A8ADB6] leading-relaxed normal-case font-sans">
                      <span className="font-semibold text-[#F4F4F0]">Impact Score</span>{" "}
                      measures pull request scope from diff lines, files touched, repository stars, and merge status (0–100 per PR).
                    </p>
                  </div>
                </div>
              </div>
              <div className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-[#DAFA9C]">
                {totalImpact}
              </div>
            </div>
            {attestations.length > 0 && (
              <button
                type="button"
                onClick={handleDownloadResume}
                disabled={isPdfLoading}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-[#17181B] hover:bg-[#1C1E23] text-[#F4F4F0] border border-[#2B2E36] hover:border-[#3A3E48] rounded-[4px] transition-colors text-xs font-medium disabled:opacity-50 cursor-pointer min-h-[44px]"
              >
                {isPdfLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Download className="w-4 h-4 text-[#DAFA9C]" />
                )}
                Download PDF Résumé
              </button>
            )}
          </div>
        </div>

        {/* Stats grid */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mb-8 sm:mb-10">
          <PublicStat icon={GitMerge} label="Merged PRs" value={attestations.length} />
          <PublicStat
            icon={Trophy}
            label="Total Impact"
            value={totalImpact}
            tooltip="measures pull request scope from diff lines, files touched, repository stars, and merge status (0–100 per PR)."
            tooltipAlign="right"
          />
          <PublicStat
            icon={Activity}
            label="Total Contributions"
            value={ghStats ? ghStats.totalContributions.toLocaleString() : null}
          />
          <PublicStat
            icon={GitCommit}
            label="Total Commits"
            value={ghStats ? ghStats.totalCommits.toLocaleString() : null}
          />
        </div>

        {/* Tab Navigation (mirrors the private Profile dashboard tabs) */}
        <div
          role="tablist"
          aria-label="Public profile sections"
          className="flex gap-6 border-b border-[#22242A] mb-6 overflow-x-auto"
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
                aria-controls={`public-panel-${tab.key}`}
                onClick={() => setActiveTab(tab.key)}
                className={`px-1 py-2.5 text-xs font-mono font-bold uppercase tracking-wider transition-colors border-b-2 -mb-[1px] flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                  isActive
                    ? "border-[#DAFA9C] text-[#F4F4F0]"
                    : "border-transparent text-[#8C929C] hover:text-[#F4F4F0]"
                }`}
              >
                <Icon className={`w-3.5 h-3.5 ${isActive ? "text-[#DAFA9C]" : "text-[#8C929C]"}`} />
                {tab.label}
                <span className="px-1.5 py-0.5 text-[10px] rounded-[3px] bg-[#141518] border border-[#2B2E36] text-[#A8ADB6] tabular-nums">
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
              <div className="text-center py-14 sm:py-16 px-4 border border-dashed border-[#2B2E36] rounded-[4px] bg-[#141518]">
                <ShieldCheck className="mx-auto h-10 w-10 text-[#8C929C] mb-3" />
                <h3 className="text-base font-medium text-[#F4F4F0] mb-1.5">No credentials yet</h3>
                <p className="text-sm text-[#A8ADB6] max-w-sm mx-auto">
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
              <div className="text-center py-14 sm:py-16 px-4 border border-dashed border-[#2B2E36] rounded-[4px] bg-[#141518]">
                <FolderGit2 className="mx-auto h-10 w-10 text-[#8C929C] mb-3" />
                <h3 className="text-base font-medium text-[#F4F4F0] mb-1.5">No live projects yet</h3>
                <p className="text-sm text-[#A8ADB6] max-w-sm mx-auto">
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
    <div className="bg-[#141518] border border-[#2B2E36] rounded-[4px] p-3.5 sm:p-4 relative min-w-0">
      <div className="w-8 h-8 rounded-[4px] bg-[#0B0C0E] border border-[#22242A] flex items-center justify-center text-[#A8ADB6] mb-3">
        <Icon className="w-4 h-4" />
      </div>
      {value == null ? (
        <div className="h-7 w-16 bg-[#17181B] rounded-[4px] mb-1" />
      ) : (
        <div className="text-xl sm:text-2xl font-bold text-[#F4F4F0] font-mono tabular-nums mb-1 truncate">
          {value}
        </div>
      )}
      <div className="text-[10px] sm:text-xs text-[#8C929C] font-mono uppercase tracking-wider flex items-center gap-1.5">
        <span className="truncate">{label}</span>
        {tooltip && (
          <div className="relative group/tooltip shrink-0">
            <Info
              tabIndex={0}
              className="w-3.5 h-3.5 text-[#8C929C] hover:text-[#F4F4F0] cursor-help transition-colors outline-none"
            />
            <div
              className={`absolute bottom-full ${tooltipPosition} mb-2 w-56 sm:w-64 p-3 bg-[#17181B] border border-[#2B2E36] rounded-[4px] shadow-2xl text-left opacity-0 invisible group-hover/tooltip:opacity-100 group-hover/tooltip:visible group-focus-within/tooltip:opacity-100 group-focus-within/tooltip:visible transition-all duration-200 z-50 pointer-events-none`}
            >
              <p className="text-xs text-[#A8ADB6] leading-relaxed normal-case font-sans tracking-normal">
                <span className="font-semibold text-[#F4F4F0]">Impact Score</span>{" "}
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
