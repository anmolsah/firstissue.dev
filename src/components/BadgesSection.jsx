import React, { useState, useMemo } from 'react';
import { Award, Lock, ChevronRight, ChevronDown, ChevronUp } from 'lucide-react';
import BadgeCard from './BadgeCard';
import BadgeModal from './BadgeModal';
import { BADGE_DEFINITIONS, checkEarnedBadges, getNextBadgeToUnlock } from '../utils/badgeSystem';

const FILTER_TABS = [
  { key: 'all', label: 'All' },
  { key: 'earned', label: 'Earned' },
  { key: 'locked', label: 'Locked' },
];

const BadgesSection = ({ stats, contributions = [], attestations = [], projects = [] }) => {
  const [selectedBadge, setSelectedBadge] = useState(null);
  const [showModal, setShowModal] = useState(false);
  const [activeFilter, setActiveFilter] = useState('all');
  const [isCollapsed, setIsCollapsed] = useState(false);

  const earnedBadges = useMemo(
    () => stats ? checkEarnedBadges(stats, contributions, attestations, projects) : [],
    [stats, contributions, attestations, projects]
  );

  const allBadges = useMemo(() => Object.values(BADGE_DEFINITIONS), []);
  const earnedBadgeIds = useMemo(() => earnedBadges.map((b) => b.id), [earnedBadges]);

  const badgesWithStatus = useMemo(
    () =>
      allBadges.map((badge) => ({
        ...badge,
        earned: earnedBadgeIds.includes(badge.id),
        earnedAt: earnedBadges.find((b) => b.id === badge.id)?.earnedAt,
      })),
    [allBadges, earnedBadgeIds, earnedBadges]
  );

  const filteredBadges = useMemo(() => {
    switch (activeFilter) {
      case 'earned':
        return badgesWithStatus.filter((b) => b.earned);
      case 'locked':
        return badgesWithStatus.filter((b) => !b.earned);
      default:
        return [
          ...badgesWithStatus.filter((b) => b.earned),
          ...badgesWithStatus.filter((b) => !b.earned),
        ];
    }
  }, [badgesWithStatus, activeFilter]);

  const handleBadgeClick = (badge) => {
    setSelectedBadge(badge);
    setShowModal(true);
  };

  const earnedCount = earnedBadges.length;
  const totalCount = allBadges.length;
  const completionPercentage =
    totalCount > 0 ? Math.round((earnedCount / totalCount) * 100) : 0;

  const nextBadge = useMemo(
    () => (stats ? getNextBadgeToUnlock(stats, contributions, attestations, projects) : null),
    [stats, contributions, attestations, projects]
  );

  return (
    <div className="bg-surface rounded-[10px] border border-hairline overflow-hidden">
      <div className={`p-5 ${!isCollapsed ? 'border-b border-hairline' : ''}`}>
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-[10px] bg-tint border border-line flex items-center justify-center">
              <Award className="w-5 h-5 text-action" />
            </div>
            <div>
              <h3 className="text-xs font-mono font-semibold text-ink uppercase tracking-wider">
                Achievements
              </h3>
              <p className="text-xs text-subtle mt-0.5 font-mono tabular-nums">
                {earnedCount} of {totalCount} badges earned
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="relative w-12 h-12 shrink-0">
              <svg className="w-12 h-12 -rotate-90" viewBox="0 0 56 56" aria-hidden="true">
                <circle
                  cx="28"
                  cy="28"
                  r="24"
                  stroke="var(--border-default)"
                  strokeWidth="3.5"
                  fill="none"
                />
                <circle
                  cx="28"
                  cy="28"
                  r="24"
                  stroke="var(--accent)"
                  strokeWidth="3.5"
                  fill="none"
                  strokeDasharray={`${2 * Math.PI * 24}`}
                  strokeDashoffset={`${2 * Math.PI * 24 * (1 - completionPercentage / 100)}`}
                  className="transition-all duration-700"
                  strokeLinecap="round"
                />
              </svg>
              <div className="absolute inset-0 flex items-center justify-center">
                <span className="text-[11px] font-mono font-semibold text-ink tabular-nums">
                  {completionPercentage}%
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setIsCollapsed((prev) => !prev)}
              aria-expanded={!isCollapsed}
              aria-label={isCollapsed ? 'Expand achievements section' : 'Collapse achievements section'}
              title={isCollapsed ? 'Expand Achievements' : 'Collapse Achievements'}
              className="p-2 rounded-[10px] bg-well border border-line hover:border-edge text-subtle hover:text-ink transition-colors cursor-pointer"
            >
              {isCollapsed ? (
                <ChevronDown className="w-4 h-4" />
              ) : (
                <ChevronUp className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>

        {!isCollapsed && nextBadge && earnedCount < totalCount && (
          <button
            type="button"
            onClick={() => handleBadgeClick({ ...nextBadge, earned: false })}
            className="mt-4 w-full flex items-center gap-3 p-3 bg-well rounded-[10px] border border-hairline hover:border-line transition-colors group cursor-pointer"
          >
            <img src={nextBadge.image} width="48" height="48" alt="" />
            <div className="flex-1 text-left min-w-0">
              <p className="text-[11px] text-muted font-mono uppercase tracking-wider">
                Next Milestone
              </p>
              <p className="text-xs text-ink font-semibold truncate mt-0.5">
                {nextBadge.name}
              </p>
            </div>
            <ChevronRight className="w-4 h-4 text-muted group-hover:text-action transition-colors shrink-0" />
          </button>
        )}
      </div>

      {!isCollapsed && (
        <>
          <div
            role="group"
            aria-label="Filter achievements by status"
            className="px-3 sm:px-5 pt-3 pb-1 flex flex-wrap gap-1.5 border-b border-hairline bg-paper"
          >
            {FILTER_TABS.map((tab) => {
              const count =
                tab.key === 'all'
                  ? totalCount
                  : tab.key === 'earned'
                  ? earnedCount
                  : totalCount - earnedCount;
              const isActive = activeFilter === tab.key;

              return (
                <button
                  key={tab.key}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => setActiveFilter(tab.key)}
                  className={`px-3 py-1.5 rounded-[10px] text-xs font-mono transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-tint text-ink border border-line'
                      : 'text-muted hover:text-ink border border-transparent'
                  }`}
                >
                  {tab.label}
                  <span
                    className={`ml-1.5 tabular-nums ${
                      isActive ? 'text-action' : 'text-muted'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="p-5">
            {filteredBadges.length > 0 ? (
              <div className="grid grid-cols-[repeat(auto-fit,minmax(min(128px,100%),1fr))] gap-2.5 sm:gap-3">
                {filteredBadges.map((badge) => (
                  <BadgeCard
                    key={badge.id}
                    badge={badge}
                    earned={badge.earned}
                    onClick={() => handleBadgeClick(badge)}
                  />
                ))}
              </div>
            ) : (
              <div className="py-8 text-center">
                <div className="w-10 h-10 mx-auto mb-3 rounded-[10px] bg-tint border border-line flex items-center justify-center">
                  {activeFilter === 'earned' ? (
                    <Award className="w-5 h-5 text-muted" />
                  ) : (
                    <Lock className="w-5 h-5 text-muted" />
                  )}
                </div>
                <p className="text-xs text-subtle">
                  {activeFilter === 'earned'
                    ? 'No badges earned yet. Submit a pull request to unlock your first milestone.'
                    : 'All milestone badges unlocked.'}
                </p>
              </div>
            )}
          </div>

          {earnedCount === 0 && activeFilter === 'all' && (
            <div className="px-5 pb-5">
              <div className="p-4 bg-well rounded-[10px] border border-hairline text-center">
                <Award className="w-5 h-5 text-action mx-auto mb-2" />
                <h4 className="text-ink font-semibold mb-1 text-xs uppercase tracking-wider">
                  First Milestone Waiting
                </h4>
                <p className="text-xs text-subtle">
                  Start logging contributions to track verified achievements.
                </p>
              </div>
            </div>
          )}
        </>
      )}

      {showModal && selectedBadge && (
        <BadgeModal
          badge={selectedBadge}
          earned={selectedBadge.earned}
          onClose={() => setShowModal(false)}
        />
      )}
    </div>
  );
};

export default BadgesSection;
