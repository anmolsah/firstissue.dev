import { Panorama } from "../components/Valley";
import { useParams, Link, Navigate } from "react-router-dom";
import { ArrowLeft, Github } from "lucide-react";
import {
  ALL_BADGES,
  checkEarnedBadges,
  getBadgeRarityInfo,
} from "../utils/badgeSystem";
import BadgeCard from "../components/BadgeCard";
import BadgeImage from "../components/BadgeImage";
import BadgeActions from "../components/BadgeActions";
import { BrandLogo } from "../components/BrandMark";
import { useState } from "react";
import { useAuth } from "../contexts/AuthContext";
import { useGitHubSync } from "../hooks/useGitHubSync";
import { useAttestations } from "../hooks/useProofOfWork";
import { useUserProjects } from "../hooks/useProjects";

function MemberCollection({ userId }) {
  const { stats, contributions, loading } = useGitHubSync(userId, false);
  const proof = useAttestations(userId);
  const projects = useUserProjects(userId);
  const ready = stats && !loading && proof.isSuccess && projects.isSuccess;
  const badges = ready
    ? checkEarnedBadges(stats, contributions, proof.data, projects.data)
    : null;
  return (
    <BadgeCollection earned={badges && new Set(badges.map((b) => b.id))} />
  );
}

const RARITIES = [...new Set(ALL_BADGES.map((badge) => badge.rarity))];

function BadgeCollection({ earned }) {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("All badges");
  const [rarity, setRarity] = useState("all");
  const known = Boolean(earned);
  const matches = ALL_BADGES.filter(
    (b) =>
      b.name.toLowerCase().includes(search.toLowerCase().trim()) &&
      (rarity === "all" || b.rarity === rarity) &&
      (!known ||
        filter === "All badges" ||
        earned.has(b.id) === (filter === "Earned")),
  );
  return (
    <main className="valley-wrap pt-28 pb-20">
      <Panorama kind="chest">
        <h1>Badge collection</h1>
        <p>
          {known
            ? earned.size + " of " + ALL_BADGES.length + " earned"
            : "Explore all " +
              ALL_BADGES.length +
              " badges and see how to earn them."}
        </p>
        {known && (
          <progress
            aria-label="Badges earned"
            value={earned.size}
            max={ALL_BADGES.length}
            className="mt-4 w-2/3 h-2 accent-action"
          />
        )}
      </Panorama>
      <div className="flex gap-4 items-center justify-between flex-wrap my-7">
        {known && (
          <div className="flex rounded-xl p-1 bg-tint border border-line">
            {["All badges", "Earned", "Locked"].map((label) => (
              <button
                key={label}
                onClick={() => setFilter(label)}
                aria-pressed={filter === label}
                className={
                  "rounded-lg px-3 py-2 text-sm font-semibold " +
                  (filter === label
                    ? "bg-surface shadow-sm text-action"
                    : "text-muted")
                }
              >
                {label}
              </button>
            ))}
          </div>
        )}
        <label className="flex items-center gap-2 text-sm font-semibold text-subtle">
          Rarity
          <select
            value={rarity}
            onChange={(e) => setRarity(e.target.value)}
            className="bg-surface border border-line rounded-xl px-4 py-3 text-sm font-normal text-ink"
          >
            <option value="all">All</option>
            {RARITIES.map((value) => (
              <option key={value} value={value}>
                {getBadgeRarityInfo(value).label}
              </option>
            ))}
          </select>
        </label>
        <input
          aria-label="Search badges"
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search badges"
          className="bg-surface border border-line rounded-xl px-4 py-3 text-sm w-full sm:w-72"
        />
      </div>
      <p role="status" className="mb-4 text-sm text-muted">
        {matches.length
          ? `${matches.length} ${matches.length === 1 ? "badge" : "badges"}`
          : "No badges match this filter."}
      </p>
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
        {matches.map((item) => (
          <BadgeCard
            key={item.id}
            badge={item}
            earned={known ? earned.has(item.id) : undefined}
          />
        ))}
      </div>
    </main>
  );
}

const BadgeShowcasePage = () => {
  const { badgeId } = useParams();
  const { user } = useAuth();
  const badge = ALL_BADGES.find((item) => item.id === badgeId);

  if (!badgeId)
    return user ? <MemberCollection userId={user.id} /> : <BadgeCollection />;
  if (!badge) return <Navigate to="/badges" replace />;

  const rarityInfo = getBadgeRarityInfo(badge.rarity);

  return (
    <div className="min-h-screen bg-paper text-ink pt-[96px] pb-20 px-4 sm:px-6 lg:px-8 flex flex-col justify-center">
      <main className="max-w-4xl mx-auto w-full">
        <Link
          to="/badges"
          className="inline-flex gap-2 items-center mb-6 text-sm text-action hover:underline"
        >
          <ArrowLeft className="w-4 h-4" /> All badges
        </Link>
        <div className="grid md:grid-cols-2 gap-10 items-center">
          {/* Left Side: Badge Card Specimen */}
          <div className="flex flex-col items-center">
            <div className="bg-surface p-10 rounded-[10px] border border-line w-full max-w-sm">
              <div className="flex flex-col items-center">
                <BadgeImage badge={badge} />

                <div className="mt-5 pt-5 border-t border-hairline w-full flex flex-col items-center gap-2 text-center">
                  <p className="text-muted text-[11px] font-mono uppercase tracking-wider">
                    Badge preview
                  </p>
                  <BrandLogo size="sm" />
                </div>
              </div>
            </div>

            <div className="mt-6 w-full max-w-sm text-center">
              <BadgeActions badge={badge} />
            </div>
          </div>

          {/* Right Side: Metadata & Unlock Criteria */}
          <div className="space-y-6">
            <div>
              <div
                className={`inline-flex items-center gap-2 px-2.5 py-1 rounded-[10px] text-xs font-mono font-semibold border mb-4 uppercase tracking-wider ${rarityInfo.bgColor} ${rarityInfo.color} ${rarityInfo.borderColor}`}
              >
                {rarityInfo.label}
              </div>
              <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-ink mb-3">
                {badge.name}
              </h1>
              <p className="text-base text-subtle leading-relaxed">
                {badge.description}
              </p>
            </div>

            <div className="bg-surface p-5 rounded-[10px] border border-line space-y-2">
              <h2 className="text-xs font-mono uppercase tracking-wider text-muted flex items-center gap-2">
                <Github className="w-3.5 h-3.5 text-action" /> Unlock Criteria
              </h2>
              <p className="text-ink text-sm leading-relaxed">
                {badge.criteria.narrative}
              </p>
            </div>

            <div className="pt-2 space-y-4">
              <p className="text-sm text-muted">
                Earned automatically as open-source milestones and PR merges
                sync through your FirstIssue.dev workspace.
              </p>
              <Link
                to="/good-first-issues"
                className="inline-flex items-center gap-2 text-sm text-action hover:underline font-medium"
              >
                Browse issues by language{" "}
                <ArrowLeft className="w-4 h-4 rotate-180" />
              </Link>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};

export default BadgeShowcasePage;
