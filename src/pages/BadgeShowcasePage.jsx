import { useParams, Link, Navigate } from "react-router-dom";
import { ArrowLeft, Github } from "lucide-react";
import { ALL_BADGES, getBadgeRarityInfo } from "../utils/badgeSystem";
import BadgeCard from "../components/BadgeCard";
import BadgeImage from "../components/BadgeImage";
import BadgeActions from "../components/BadgeActions";
import { BrandLogo } from "../components/BrandMark";

const BadgeShowcasePage = () => {
  const { badgeId } = useParams();
  const badge = ALL_BADGES.find((item) => item.id === badgeId);

  if (!badgeId) {
    return (
      <main className="max-w-5xl mx-auto px-4 pt-28 pb-20">
        <h1 className="text-3xl font-bold tracking-tight text-[#F4F4F0]">Contribution badges</h1>
        <p className="mt-3 mb-7 text-sm text-[#A8ADB6]">
          Explore all {ALL_BADGES.length} badges. Select one to see how to earn it.
        </p>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
          {ALL_BADGES.map((item) => <BadgeCard key={item.id} badge={item} />)}
        </div>
      </main>
    );
  }
  if (!badge) return <Navigate to="/badges" replace />;

  const rarityInfo = getBadgeRarityInfo(badge.rarity);

  return (
    <div className="min-h-screen bg-[#0F0F0F] text-[#F4F4F0] pt-[96px] pb-20 px-4 sm:px-6 lg:px-8 flex flex-col justify-center">
      <main className="max-w-4xl mx-auto w-full">
        <Link to="/badges" className="inline-flex gap-2 items-center mb-6 text-sm text-[#DAFA9C] hover:underline">
          <ArrowLeft className="w-4 h-4" /> All badges
        </Link>
        <div className="grid md:grid-cols-2 gap-10 items-center">
          {/* Left Side: Badge Card Specimen */}
          <div className="flex flex-col items-center">
            <div
              className="bg-[#141518] p-10 rounded-[4px] border border-[#2B2E36] w-full max-w-sm"
            >
              <div className="flex flex-col items-center">
                <BadgeImage badge={badge} />

                <div className="mt-5 pt-5 border-t border-[#22242A] w-full flex flex-col items-center gap-2 text-center">
                  <p className="text-[#8C929C] text-[11px] font-mono uppercase tracking-wider">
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
                className={`inline-flex items-center gap-2 px-2.5 py-1 rounded-[4px] text-xs font-mono font-semibold border mb-4 uppercase tracking-wider ${rarityInfo.bgColor} ${rarityInfo.color} ${rarityInfo.borderColor}`}
              >
                {rarityInfo.label}
              </div>
              <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-[#F4F4F0] mb-3">
                {badge.name}
              </h1>
              <p className="text-base text-[#A8ADB6] leading-relaxed">{badge.description}</p>
            </div>

            <div className="bg-[#141518] p-5 rounded-[4px] border border-[#2B2E36] space-y-2">
              <h2 className="text-xs font-mono uppercase tracking-wider text-[#8C929C] flex items-center gap-2">
                <Github className="w-3.5 h-3.5 text-[#DAFA9C]" /> Unlock Criteria
              </h2>
              <p className="text-[#F4F4F0] text-sm leading-relaxed">{badge.criteria.narrative}</p>
            </div>

            <div className="pt-2 space-y-4">
              <p className="text-sm text-[#8C929C]">
                Earned automatically as open-source milestones and PR merges sync through your FirstIssue.dev workspace.
              </p>
              <Link
                to="/good-first-issues"
                className="inline-flex items-center gap-2 text-sm text-[#DAFA9C] hover:underline font-medium"
              >
                Browse issues by language <ArrowLeft className="w-4 h-4 rotate-180" />
              </Link>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};

export default BadgeShowcasePage;
