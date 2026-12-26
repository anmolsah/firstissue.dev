import React, { useEffect, useCallback } from 'react';
import { X, Calendar, CheckCircle, Lock } from 'lucide-react';
import { getBadgeRarityInfo } from '../utils/badgeSystem';
import BadgeActions from './BadgeActions';

const BadgeModal = ({ badge, earned, onClose }) => {
  const rarityInfo = getBadgeRarityInfo(badge.rarity);

  const handleClose = useCallback(() => {
    onClose();
  }, [onClose]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && !e.defaultPrevented) handleClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [handleClose]);

  useEffect(() => {
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = ''; };
  }, []);

  if (!badge) return null;

  return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75"
        onClick={(e) => {
          if (e.target === e.currentTarget) handleClose();
        }}
        role="dialog"
        aria-modal="true"
        aria-label={`${badge.name} badge details`}
      >
        <div
          className="relative w-full max-w-md bg-surface rounded-[10px] border border-line overflow-hidden max-h-[90vh] overflow-y-auto shadow-2xl"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            onClick={handleClose}
            className="absolute top-4 right-4 p-1.5 text-subtle hover:text-ink hover:bg-wash rounded-[10px] transition-colors z-10"
            aria-label="Close badge details"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="relative pt-10 pb-6 px-6 flex flex-col items-center bg-paper border-b border-hairline">
            <img src={badge.image} alt="" width="176" height="176" />
            <h2 className={`mt-3 text-xl font-semibold text-center tracking-tight ${
              earned ? 'text-ink' : 'text-muted'
            }`}>
              {badge.name}
            </h2>

            <div className={`mt-2.5 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-[10px] text-xs font-mono uppercase tracking-wider ${rarityInfo.bgColor} ${rarityInfo.color} border ${rarityInfo.borderColor}`}>
              {rarityInfo.label}
            </div>
          </div>

          <div className="p-6 space-y-4">
            <p className="text-xs text-subtle text-center leading-relaxed">
              {badge.description}
            </p>

            <div className="bg-well rounded-[10px] border border-hairline p-4">
              <h3 className="text-xs font-mono text-muted uppercase tracking-wider mb-2">
                Criteria
              </h3>
              <div className="flex items-start gap-2.5">
                <div className={`w-4 h-4 rounded-full shrink-0 mt-0.5 flex items-center justify-center ${
                  earned ? 'bg-positive/20' : 'bg-tint'
                }`}>
                  {earned ? (
                    <CheckCircle className="w-3 h-3 text-positive" />
                  ) : (
                    <div className="w-1.5 h-1.5 rounded-full bg-muted" />
                  )}
                </div>
                <p className={`text-xs ${earned ? 'text-ink' : 'text-subtle'}`}>
                  {badge.criteria.narrative}
                </p>
              </div>
            </div>

            {earned && badge.issuedAt && (
              <div className="flex items-center gap-3 p-3 bg-positive/10 border border-positive/30 rounded-[10px]">
                <Calendar className="w-4 h-4 text-positive shrink-0" />
                <div>
                  <p className="text-xs font-mono text-positive uppercase tracking-wider">Credential issued</p>
                  <p className="text-xs text-ink mt-0.5 tabular-nums">
                    {new Date(badge.issuedAt).toLocaleDateString('en-US', {
                      year: 'numeric', month: 'long', day: 'numeric'
                    })}
                  </p>
                </div>
              </div>
            )}

            {earned === false && (
              <div className="flex items-center gap-3 p-3 bg-well border border-hairline rounded-[10px]">
                <Lock className="w-3.5 h-3.5 text-muted shrink-0" />
                <p className="text-xs text-muted">
                  Complete the criteria above to unlock this badge.
                </p>
              </div>
            )}

            {earned !== false && <BadgeActions badge={badge} profile />}

            <div className="pt-3 border-t border-hairline flex items-center justify-between text-xs">
              <span className="text-muted font-mono uppercase">Issuer</span>
              <span className="text-ink font-medium">{badge.issuer.name}</span>
            </div>
          </div>
        </div>
      </div>
  );
};

export default BadgeModal;
