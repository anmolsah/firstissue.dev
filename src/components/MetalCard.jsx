import { impactPoints } from '../../supabase/functions/_shared/impactScore.js';
import React, { useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { motion as Motion, AnimatePresence } from 'framer-motion';
import {
  ExternalLink,
  Code,
  Star,
  Github,
  Download,
  CheckCircle,
  ChevronDown,
  RefreshCw,
  FileDiff,
} from 'lucide-react';
import { toPng } from 'html-to-image';

const formatNumber = (num) => {
  if (num >= 1000) return (num / 1000).toFixed(1) + 'k';
  return num;
};

const MetalCard = ({ attestation, showActions = true, isOwner = false, onRegenerate }) => {
  const cardRef = useRef(null);
  const [isExporting, setIsExporting] = useState(false);
  const [isDeepDiveOpen, setIsDeepDiveOpen] = useState(false);
  const [isRegenerating, setIsRegenerating] = useState(false);
  const tags = Array.isArray(attestation.tech_stack)
    ? attestation.tech_stack.filter(tag => typeof tag === 'string') : [];
  const highlights = Array.isArray(attestation.technical_highlights)
    ? attestation.technical_highlights.filter(text => typeof text === 'string') : [];

  const handleDownload = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!cardRef.current || isExporting) return;

    try {
      // Remove expanded details before measuring the card, even mid-animation.
      flushSync(() => {
        setIsExporting(true);
        setIsDeepDiveOpen(false);
      });

      const dataUrl = await toPng(cardRef.current, {
        filter: (node) => !node.hasAttribute?.('data-export-hide'),
        quality: 1.0,
        pixelRatio: 4,
        skipFonts: false,
        cacheBust: true,
        backgroundColor: getComputedStyle(cardRef.current).backgroundColor,
        style: {
          transform: 'none',
        },
      });

      const link = document.createElement('a');
      link.download = `${(attestation.repo_name || 'contribution').replace('/', '-')}-pow.png`;
      link.href = dataUrl;
      link.click();
    } catch (err) {
      console.error('Failed to export image:', err);
    } finally {
      setIsExporting(false);
    }
  };

  const handleRegenerate = async (e) => {
    e.stopPropagation();
    if (onRegenerate && !isRegenerating) {
      setIsRegenerating(true);
      try {
        await onRegenerate(attestation.id);
      } finally {
        setIsRegenerating(false);
      }
    }
  };

  const shortHash = attestation.tx_hash
    ? `${attestation.tx_hash.substring(0, 8)}...${attestation.tx_hash.substring(
        attestation.tx_hash.length - 6
      )}`
    : 'Indexing...';
  const score = impactPoints(attestation.impact_score);

  const TIERS = {
    legendary: {
      label: 'High Impact',
      accent: 'var(--status-review)',
      borderClass: 'border-warning/40 hover:border-warning/70',
    },
    epic: {
      label: 'Strong Impact',
      accent: 'var(--status-info)',
      borderClass: 'border-info/40 hover:border-info/70',
    },
    rare: {
      label: 'Verified Merge',
      accent: 'var(--status-ready)',
      borderClass: 'border-positive/35 hover:border-positive/65',
    },
    standard: {
      label: 'Merged PR',
      accent: 'var(--text-secondary)',
      borderClass: 'border-line hover:border-edge',
    },
  };

  const tierKey =
    score >= 80
      ? 'legendary'
      : score >= 50
      ? 'epic'
      : score >= 25
      ? 'rare'
      : 'standard';
  const tier = TIERS[tierKey];
  const meterPct = score;
  const repoLabel = typeof attestation.repo_name === 'string' ? attestation.repo_name.trim() : '';
  const prNumLabel =
    attestation.pr_number !== undefined && attestation.pr_number !== null && String(attestation.pr_number).trim() !== ''
      ? `#${String(attestation.pr_number).trim()}`
      : '';
  const prContext = [repoLabel, prNumLabel].filter(Boolean).join(' ');
  const summaryAriaLabel = prContext
    ? `Generate quantified impact summary for ${prContext}`
    : 'Generate quantified impact summary';
  const downloadAriaLabel = prContext
    ? `Download Proof of Work card as PNG for ${prContext}`
    : 'Download Proof of Work card as PNG';
  const githubAriaLabel = prContext
    ? `View pull request ${prContext} on GitHub`
    : 'View pull request on GitHub';

  return (
    <div className="w-full h-full min-h-[220px]">
      <div
        ref={cardRef}
        onClick={() => setIsDeepDiveOpen(!isDeepDiveOpen)}
        className={`flex flex-col w-full h-full rounded-2xl overflow-hidden border bg-surface shadow-sm transition-colors ${tier.borderClass} ${attestation.headline ? "cursor-pointer" : ""}`}
        style={{ backgroundImage: `linear-gradient(150deg, color-mix(in srgb, ${tier.accent} 6%, transparent), transparent 55%)` }}
      >
        <div
          className="h-1 w-full shrink-0"
          style={{ backgroundColor: tier.accent }}
          aria-hidden="true"
        />

        <div className="p-5 flex flex-col flex-1 text-ink [overflow-wrap:anywhere]">
          {/* Header */}
          <div className="mb-4">
            <div className="flex min-w-0 items-center gap-2">
              <div className="size-6 shrink-0 rounded-lg bg-surface border border-line flex items-center justify-center">
                <Code className="size-3.5 text-action" />
              </div>
              <span className="min-w-0 [overflow-wrap:anywhere] text-sm font-mono font-medium text-ink" title={attestation.repo_name}>
                {attestation.repo_name}
              </span>
              <CheckCircle className="size-3.5 shrink-0 text-positive" />
            </div>
            <div className="flex flex-wrap items-center gap-2 mt-1.5 pl-8">
              {attestation.repo_stars > 0 && (
                <span className="flex items-center gap-1 text-xs font-mono tabular-nums text-subtle">
                  <Star className="size-3 text-warning" fill="currentColor" />
                  {formatNumber(attestation.repo_stars)}
                </span>
              )}
              <span className="ml-auto shrink-0 text-xs font-semibold text-action">FirstIssue.dev</span>
            </div>
          </div>

          {/* Body */}
          <div className="flex flex-col flex-1 mb-4">
            {attestation.headline ? (
              <>
                <span className="text-xs text-subtle mb-1">AI-generated summary</span>
                <h3 className="font-bold text-lg leading-snug mb-2 text-ink">
                  {attestation.headline}
                </h3>
                <p className="text-sm text-subtle leading-relaxed mb-3 line-clamp-3">
                  {attestation.impact_summary}
                </p>
                {tags.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mb-3">
                    {tags.slice(0, 4).map((tag) => (
                      <span
                        key={tag}
                        className="px-2 py-1 rounded-md bg-tint border border-line text-xs font-mono text-subtle"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                )}
              </>
            ) : (
              <h3 className="font-bold text-base leading-snug mb-2 line-clamp-2 text-ink">
                <span className="text-muted mr-1.5 font-mono tabular-nums">
                  #{attestation.pr_number}
                </span>
                {attestation.pr_title}
              </h3>
            )}

            {!isExporting && <AnimatePresence>
              {isDeepDiveOpen && attestation.headline && (
                <Motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  className="mb-3 overflow-hidden"
                >
                  <div className="pt-2.5 pb-2 border-t border-line">
                    {attestation.problem_solved && (
                      <div className="mb-2.5">
                        <h4 className="text-[11px] font-mono text-muted uppercase tracking-wider mb-1">
                          Problem Solved
                        </h4>
                        <p className="text-xs text-subtle leading-relaxed">
                          {attestation.problem_solved}
                        </p>
                      </div>
                    )}
                    {highlights.length > 0 && (
                        <div>
                          <h4 className="text-[11px] font-mono text-muted uppercase tracking-wider mb-1">
                            Highlights
                          </h4>
                          <ul className="list-disc list-inside text-xs text-subtle space-y-1">
                            {highlights.map((hl, i) => (
                              <li key={i}>{hl}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                  </div>
                </Motion.div>
              )}
            </AnimatePresence>}

            <div className="mt-auto pt-2">
              <div className="flex flex-wrap gap-2 items-center justify-between mb-2">
                <div className="flex flex-wrap items-center gap-2">
                  {(attestation.additions > 0 || attestation.deletions > 0) && (
                    <div className="flex items-center gap-1.5 text-xs font-mono tabular-nums">
                      <span className="text-positive">+{attestation.additions}</span>
                      <span className="text-muted">/</span>
                      <span className="text-danger">-{attestation.deletions}</span>
                    </div>
                  )}
                  {attestation.changed_files > 0 && (
                    <div className="flex items-center gap-1 text-xs font-mono tabular-nums text-muted">
                      <FileDiff className="w-3 h-3" />
                      {attestation.changed_files} files
                    </div>
                  )}
                </div>

                <span
                  className="text-xs font-semibold font-mono tabular-nums whitespace-nowrap ml-auto" title={tier.label}
                  style={{ color: tier.accent }}
                >
                  {score}
                  <span className="text-muted">/100</span>
                </span>
              </div>

              <div className="h-1.5 w-full rounded-full bg-line overflow-hidden">
                <div
                  className="h-full transition-all duration-500"
                  style={{
                    width: `${meterPct}%`,
                    backgroundColor: tier.accent,
                  }}
                />
              </div>
            </div>
          </div>

          {/* Footer - SHA-256 Attestation Stamp */}
          <div className="mt-auto border-t border-line flex flex-wrap gap-3 justify-between items-center bg-well -mx-5 -mb-5 px-5 py-3">
            <div className="flex flex-col gap-0.5">
              <span className="text-[11px] font-mono text-muted uppercase tracking-wide flex items-center gap-1">
                Attestation SHA-256
                {attestation.headline && (
                  <ChevronDown
                    data-export-hide
                    className={`w-3 h-3 transition-transform ${
                      isDeepDiveOpen ? 'rotate-180' : ''
                    }`}
                  />
                )}
              </span>
              <span className="text-xs font-mono text-ink flex items-center gap-1.5 tabular-nums">
                <Github className="w-3 h-3 text-muted" />
                {shortHash}
              </span>
            </div>

            <div data-export-hide className="flex items-center gap-1.5 relative z-10">
              {showActions && isOwner && !attestation.headline && (
                <button
                  type="button"
                  onClick={handleRegenerate}
                  title="Generate impact summary"
                  aria-label={summaryAriaLabel}
                  disabled={isRegenerating}
                  className="w-8 h-8 rounded-lg bg-surface hover:bg-wash text-subtle hover:text-action border border-line transition-colors flex items-center justify-center cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${
                      isRegenerating ? 'animate-spin' : ''
                    }`}
                  />
                </button>
              )}
              {showActions && (
                <button
                  type="button"
                  onClick={handleDownload}
                  disabled={isExporting}
                  title="Download PNG"
                  aria-label={downloadAriaLabel}
                  className="w-8 h-8 rounded-lg bg-surface hover:bg-wash text-subtle hover:text-action border border-line transition-colors flex items-center justify-center cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                </button>
              )}
              <a
                href={`https://github.com/${attestation.repo_name}/pull/${attestation.pr_number}`}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => e.stopPropagation()}
                title="View Pull Request on GitHub"
                aria-label={githubAriaLabel}
                className="w-8 h-8 rounded-lg bg-surface hover:bg-wash text-subtle hover:text-ink border border-line transition-colors flex items-center justify-center cursor-pointer"
              >
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default MetalCard;
