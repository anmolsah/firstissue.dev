import React, { useEffect, useState, useCallback } from 'react';
import { X } from 'lucide-react';
import { getBadgeRarityInfo } from '../utils/badgeSystem';

const BadgeUnlockedNotification = ({ badge, onClose }) => {
  const [phase, setPhase] = useState('entering');
  const rarityInfo = getBadgeRarityInfo(badge.rarity);

  const handleDismiss = useCallback(() => {
    setPhase('exiting');
    setTimeout(onClose, 250);
  }, [onClose]);

  useEffect(() => {
    const enterTimer = setTimeout(() => setPhase('visible'), 50);
    const closeTimer = setTimeout(() => {
      handleDismiss();
    }, 6000);

    return () => {
      clearTimeout(enterTimer);
      clearTimeout(closeTimer);
    };
  }, [handleDismiss]);

  const animClass =
    phase === 'entering'
      ? 'translate-x-full opacity-0 scale-95'
      : phase === 'exiting'
      ? 'animate-notification-out'
      : 'animate-notification-in';

  return (
    <div
      className={`fixed top-4 right-4 z-50 max-w-sm w-full ${animClass}`}
      role="alert"
      aria-live="polite"
    >
      <div className="relative bg-tint border border-line rounded-[10px] p-4 shadow-2xl overflow-hidden">
        <div className="absolute top-0 left-0 right-0 h-[2px] bg-action" />

        <button
          type="button"
          onClick={handleDismiss}
          className="absolute top-3 right-3 p-1 text-muted hover:text-ink transition-colors rounded-[10px] hover:bg-wash"
          aria-label="Dismiss notification"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="flex items-start gap-3 pr-6">
          <img src={badge.image} width="72" height="72" alt="" className="shrink-0" />
          <div className="flex-1 min-w-0">
            <p className="text-xs font-mono font-semibold text-action uppercase tracking-wider mb-0.5">
              Badge Unlocked
            </p>
            <h4 className="text-ink font-semibold text-sm mb-0.5 truncate">
              {badge.name}
            </h4>
            <p className="text-xs text-subtle line-clamp-2">{badge.description}</p>

            <div
              className={`inline-flex items-center gap-1.5 mt-2 px-2 py-0.5 rounded-[10px] text-[11px] font-mono ${rarityInfo.bgColor} ${rarityInfo.color} border ${rarityInfo.borderColor}`}
            >
              {rarityInfo.label}
            </div>
          </div>
        </div>

        <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-hairline">
          <div className="h-full bg-action animate-progress-bar" />
        </div>
      </div>
    </div>
  );
};

export default BadgeUnlockedNotification;
