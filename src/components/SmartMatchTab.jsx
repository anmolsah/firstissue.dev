import React, { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useSupporter } from "../contexts/SupporterContext";
import { useSmartMatch } from "../hooks/useSmartMatch";
import { useSmartMatchQuota } from "../hooks/queries/useSmartMatchQuota";
import { useRateLimiter } from "../hooks/useRateLimiter";
import { FREE_SMART_MATCH_RUNS } from "../lib/limits";
import {
  Lock,
  Loader2,
  RefreshCw,
  Star,
  Bookmark,
  BookmarkCheck,
  Zap,
  Target,
  ArrowRight,
  Crown,
  AlertCircle,
  Clock,
  ShieldAlert,
  Radar,
  Layers,
  BarChart3,
  Search,
  Gauge,
  GitPullRequest,
  EyeOff,
  RotateCcw,
  Wrench,
  Bug,
  Palette,
  FileText,
  FlaskConical,
  Sparkles,
  Calendar,
  Hammer,
  Check,
  X,
  SlidersHorizontal,
  GitMerge,
} from "lucide-react";
import ContributionKitModal from "./ContributionKitModal";
import { withUTM } from "../utils/utm";
import { trackIssueClick, trackSmartMatchEvent } from "../utils/analytics";
import { formatCompactNumber } from "../utils/issueQualityFilter";
import {
  getLocalDismissedUrls,
  recordDismissal,
  undoDismissal,
} from "../services/userSignals";
import {
  extractUserProfile,
  fetchSmartMatchPreferences,
  fetchUserTechStack,
  saveSmartMatchPreferences,
} from "../services/smartMatch";
import {
  DEFAULT_TIME_BUDGET,
  DEFAULT_WORK_TYPES,
  MAX_STACK_ITEMS,
  STACK_CATALOG,
  TIME_BUDGET_OPTIONS,
  WORK_TYPE_OPTIONS,
  deriveDefaultStack,
  formatPreferencesSummary,
} from "../utils/smartMatchPreferences";

const WORK_TYPE_ICONS = {
  bug_fixes: Bug,
  ui_frontend: Palette,
  documentation: FileText,
  tests: FlaskConical,
  small_features: Sparkles,
};

const TIME_BUDGET_ICONS = {
  quick: Zap,
  weekend: Calendar,
  deep: Hammer,
};

const SUPPORTER_COOLDOWN_SECONDS = 5;

const LOADING_STATUSES = [
  { text: "Checking indexed community & curated issues", Icon: Radar },
  { text: "Searching open unassigned issues in your stack", Icon: Search },
  { text: "Scoring stack, goal & time budget fit", Icon: Layers },
  { text: "Evaluating repo health & merge velocity", Icon: BarChart3 },
  { text: "Generating personalized match explanations", Icon: Gauge },
];

const SmartMatchLoadingScreen = ({ title = "Running Smart Match", subtitle = null }) => {
  const [progress, setProgress] = useState(0);
  const [statusIndex, setStatusIndex] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => {
      setProgress((old) => {
        if (old >= 98) return 98;
        const remaining = 98 - old;
        const diff = Math.random() * Math.min(remaining * 0.08, 4) + 0.4;
        return Math.min(old + diff, 98);
      });
    }, 250);

    const statusTimer = setInterval(() => {
      setStatusIndex((prev) => (prev + 1) % LOADING_STATUSES.length);
    }, 2600);

    return () => {
      clearInterval(timer);
      clearInterval(statusTimer);
    };
  }, []);

  const progressPercent = Math.floor(progress);
  const CurrentIcon = LOADING_STATUSES[statusIndex].Icon;

  return (
    <div className="flex flex-col items-center justify-center py-16 min-h-[420px] px-4">
      <div className="w-full max-w-md bg-[#141518] border border-[#2B2E36] rounded-[4px] p-6 sm:p-8 space-y-6">
        <div className="flex items-center justify-between border-b border-[#22242A] pb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-[4px] bg-[#0B0C0E] border border-[#22242A] flex items-center justify-center text-[#DAFA9C]">
              <Loader2 className="w-4 h-4 animate-spin" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-[#F4F4F0]">{title}</h3>
            </div>
          </div>
          <span className="text-xl font-bold font-mono tabular-nums text-[#DAFA9C]">
            {progressPercent}%
          </span>
        </div>

        <p className="text-xs text-[#A8ADB6] leading-relaxed">
          {subtitle ||
            "Matching your confirmed stack and goals against active unassigned issues, weighted by your GitHub history."}
        </p>

        <div className="space-y-3">
          <div className="w-full h-1.5 rounded-[2px] bg-[#0B0C0E] border border-[#22242A] overflow-hidden">
            <div
              className="h-full bg-[#DAFA9C] transition-all duration-300 ease-out"
              style={{ width: `${progress}%` }}
            />
          </div>

          <div className="flex items-center gap-2 text-xs font-mono text-[#A8ADB6]">
            <CurrentIcon className="w-3.5 h-3.5 text-[#DAFA9C] shrink-0" />
            <span className="truncate">{LOADING_STATUSES[statusIndex].text}</span>
          </div>
        </div>
      </div>
    </div>
  );
};

/**
 * Detect -> Confirm -> Match: 3-step pre-filled setup card
 */
const SmartMatchSetupCard = ({
  detectedProfile,
  initialPreferences,
  saving,
  isEditing,
  onSave,
  onCancel,
}) => {
  const defaultStack = useMemo(() => {
    if (initialPreferences?.stack?.length) return initialPreferences.stack;
    return deriveDefaultStack(detectedProfile);
  }, [initialPreferences, detectedProfile]);

  const [selectedStack, setSelectedStack] = useState(defaultStack);
  const [stackQuery, setStackQuery] = useState("");
  const [selectedWorkTypes, setSelectedWorkTypes] = useState(
    initialPreferences?.workTypes?.length ? initialPreferences.workTypes : DEFAULT_WORK_TYPES
  );
  const [timeBudget, setTimeBudget] = useState(
    initialPreferences?.timeBudget || DEFAULT_TIME_BUDGET
  );
  const [fastMergeOnly, setFastMergeOnly] = useState(
    Boolean(initialPreferences?.fastMergeOnly)
  );

  // Sync defaults if detectedProfile resolves after mount
  useEffect(() => {
    if (!initialPreferences?.stack?.length && detectedProfile) {
      setSelectedStack(deriveDefaultStack(detectedProfile));
    }
  }, [detectedProfile, initialPreferences]);

  const filteredCatalog = useMemo(() => {
    const q = stackQuery.trim().toLowerCase();
    const unselected = STACK_CATALOG.filter((item) => !selectedStack.includes(item.id));
    if (!q) return unselected.slice(0, 12);
    return unselected.filter((item) => item.label.toLowerCase().includes(q)).slice(0, 12);
  }, [stackQuery, selectedStack]);

  const handleAddStack = (id) => {
    if (selectedStack.includes(id) || selectedStack.length >= MAX_STACK_ITEMS) return;
    setSelectedStack((prev) => [...prev, id]);
    setStackQuery("");
  };

  const handleRemoveStack = (id) => {
    setSelectedStack((prev) => prev.filter((item) => item !== id));
  };

  const handleToggleWorkType = (id) => {
    setSelectedWorkTypes((prev) => {
      if (prev.includes(id)) {
        const next = prev.filter((item) => item !== id);
        return next.length === 0 ? prev : next;
      }
      return [...prev, id];
    });
  };

  const canSubmit = selectedStack.length >= 1 && selectedWorkTypes.length >= 1 && !saving;

  const detectedSummary = useMemo(() => {
    const detected = deriveDefaultStack(detectedProfile);
    return detected.join(", ");
  }, [detectedProfile]);

  return (
    <div className="max-w-2xl mx-auto py-4">
      <div className="bg-[#141518] border border-[#2B2E36] rounded-[4px] p-5 sm:p-7 space-y-6">
        <div className="flex items-start justify-between gap-4 border-b border-[#22242A] pb-4">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-[4px] bg-[#0B0C0E] border border-[#22242A] flex items-center justify-center shrink-0 text-[#DAFA9C]">
              <SlidersHorizontal className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-[#F4F4F0] tracking-tight">
                {isEditing ? "Edit Smart Match Preferences" : "Confirm your Smart Match setup"}
              </h3>
              <p className="text-xs text-[#A8ADB6] mt-0.5 leading-relaxed">
                {detectedProfile
                  ? `We detected ${detectedSummary} from your GitHub repos. Confirm or adjust in 10 seconds — saved across devices.`
                  : "Pick your stack and goal so Smart Match fetches the right open issues every time."}
              </p>
            </div>
          </div>
          {isEditing && onCancel && (
            <button
              type="button"
              onClick={onCancel}
              aria-label="Close setup"
              className="p-1.5 rounded-[4px] bg-[#0B0C0E] border border-[#22242A] text-[#8C929C] hover:text-[#F4F4F0] hover:border-[#3A3E48] transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Step 1: Stack (1-3 required, searchable catalog) */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <label className="text-xs font-mono uppercase tracking-wider text-[#F4F4F0]">
              1. Your stack <span className="text-[#8C929C]">(pick 1–{MAX_STACK_ITEMS})</span>
            </label>
            <span className="text-[11px] font-mono text-[#8C929C] tabular-nums">
              {selectedStack.length}/{MAX_STACK_ITEMS} selected
            </span>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {selectedStack.map((item) => (
              <span
                key={item}
                className="inline-flex items-center gap-1.5 text-xs font-mono px-2.5 py-1 rounded-[4px] bg-[#17181B] text-[#DAFA9C] border border-[#DAFA9C]/50 font-medium"
              >
                {item}
                <button
                  type="button"
                  onClick={() => handleRemoveStack(item)}
                  aria-label={`Remove ${item}`}
                  className="text-[#DAFA9C]/70 hover:text-[#DAFA9C] cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}
            {selectedStack.length === 0 && (
              <span className="text-xs text-[#F59E0B] font-mono">
                Select at least 1 language or framework below
              </span>
            )}
          </div>

          {selectedStack.length < MAX_STACK_ITEMS && (
            <div className="space-y-2 pt-1">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#8C929C] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={stackQuery}
                  onChange={(e) => setStackQuery(e.target.value)}
                  placeholder="Search languages & frameworks (e.g. React, Python, Rust)..."
                  aria-label="Search stack"
                  className="w-full pl-8 pr-3 py-2 text-xs bg-[#0B0C0E] border border-[#22242A] focus:border-[#DAFA9C]/60 rounded-[4px] text-[#F4F4F0] placeholder-[#6B7280] outline-none font-mono"
                />
              </div>
              <div className="flex flex-wrap gap-1.5">
                {filteredCatalog.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleAddStack(item.id)}
                    className="text-xs font-mono px-2.5 py-1 rounded-[4px] bg-[#0B0C0E] text-[#A8ADB6] border border-[#22242A] hover:border-[#3A3E48] hover:text-[#F4F4F0] transition-colors cursor-pointer"
                  >
                    + {item.label}
                  </button>
                ))}
                {filteredCatalog.length === 0 && (
                  <span className="text-xs text-[#8C929C] font-mono">
                    No matching stack items found.
                  </span>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Step 2: What kind of work do you want? */}
        <div className="space-y-2.5">
          <label className="block text-xs font-mono uppercase tracking-wider text-[#F4F4F0]">
            2. What kind of work do you want?
          </label>
          <div className="flex flex-wrap gap-2">
            {WORK_TYPE_OPTIONS.map((opt) => {
              const Icon = WORK_TYPE_ICONS[opt.id] || Sparkles;
              const active = selectedWorkTypes.includes(opt.id);
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handleToggleWorkType(opt.id)}
                  className={`inline-flex items-center gap-1.5 text-xs px-3 py-2 rounded-[4px] border transition-colors cursor-pointer ${
                    active
                      ? "bg-[#17181B] text-[#DAFA9C] border-[#DAFA9C]/55 font-medium"
                      : "bg-[#0B0C0E] text-[#A8ADB6] border-[#22242A] hover:border-[#3A3E48] hover:text-[#F4F4F0]"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{opt.label}</span>
                  {active && <Check className="w-3 h-3 ml-0.5" />}
                </button>
              );
            })}
          </div>
        </div>

        {/* Step 3: How much time do you have? */}
        <div className="space-y-2.5">
          <label className="block text-xs font-mono uppercase tracking-wider text-[#F4F4F0]">
            3. How much time do you have?
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {TIME_BUDGET_OPTIONS.map((opt) => {
              const Icon = TIME_BUDGET_ICONS[opt.id] || Clock;
              const active = timeBudget === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setTimeBudget(opt.id)}
                  className={`flex flex-col items-start text-left p-3 rounded-[4px] border transition-colors cursor-pointer ${
                    active
                      ? "bg-[#17181B] border-[#DAFA9C]/60 text-[#F4F4F0]"
                      : "bg-[#0B0C0E] border-[#22242A] text-[#A8ADB6] hover:border-[#3A3E48]"
                  }`}
                >
                  <div className="flex items-center gap-1.5 mb-1">
                    <Icon className={`w-3.5 h-3.5 ${active ? "text-[#DAFA9C]" : "text-[#8C929C]"}`} />
                    <span className="text-xs font-semibold">{opt.label}</span>
                  </div>
                  <span className="text-[11px] font-mono text-[#8C929C]">{opt.sublabel}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Optional toggle: Fast-merging maintainers */}
        <label className="flex items-start gap-3 p-3.5 rounded-[4px] bg-[#0B0C0E] border border-[#22242A] hover:border-[#3A3E48] transition-colors cursor-pointer select-none">
          <input
            type="checkbox"
            checked={fastMergeOnly}
            onChange={(e) => setFastMergeOnly(e.target.checked)}
            className="mt-0.5 accent-[#DAFA9C] w-4 h-4 cursor-pointer"
          />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-xs font-medium text-[#F4F4F0]">
              <GitMerge className="w-3.5 h-3.5 text-[#34D399]" />
              Prioritize maintainers who merge PRs quickly
            </div>
            <p className="text-[11px] text-[#8C929C] mt-0.5 leading-relaxed">
              Boosts repositories with high PR merge rates and recent maintainer activity.
            </p>
          </div>
        </label>

        <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-[#22242A]">
          {isEditing && onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="px-4 py-2 text-xs font-medium bg-[#0B0C0E] border border-[#2B2E36] hover:border-[#3A3E48] text-[#A8ADB6] hover:text-[#F4F4F0] rounded-[4px] transition-colors cursor-pointer"
            >
              Cancel
            </button>
          )}
          <button
            type="button"
            disabled={!canSubmit}
            onClick={() =>
              onSave({
                stack: selectedStack,
                workTypes: selectedWorkTypes,
                timeBudget,
                fastMergeOnly,
              })
            }
            className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold bg-[#DAFA9C] hover:bg-[#C7F275] text-[#0F0F0F] rounded-[4px] transition-colors cursor-pointer disabled:opacity-50"
          >
            {saving ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Target className="w-3.5 h-3.5" />
            )}
            {saving ? "Saving..." : "Save & Find Matches"}
          </button>
        </div>
      </div>
    </div>
  );
};

const SmartMatchTab = ({ username, token, userId, bookmarkedIssues, onToggleBookmark }) => {
  const navigate = useNavigate();
  const { isSupporter, loading: supporterLoading } = useSupporter();

  const [preferences, setPreferences] = useState(null);
  const [prefsLoading, setPrefsLoading] = useState(true);
  const [editingPrefs, setEditingPrefs] = useState(false);
  const [savingPrefs, setSavingPrefs] = useState(false);

  const [detectedProfile, setDetectedProfile] = useState(null);
  const [detectingProfile, setDetectingProfile] = useState(false);
  const [freeSetupStarted, setFreeSetupStarted] = useState(false);

  const [hiddenUrls, setHiddenUrls] = useState(() => getLocalDismissedUrls());
  const [lastDismissed, setLastDismissed] = useState(null);
  const [kitIssue, setKitIssue] = useState(null);

  // Short anti-spam cooldown for Supporters (5s) instead of 2-per-5m lockout
  const [supporterCooldown, setSupporterCooldown] = useState(0);
  const trackedRunIdRef = useRef(null);

  const {
    runId,
    matches,
    userProfile,
    loading,
    error,
    quotaExceeded,
    quota: serverQuota,
    fetchMatches,
    refresh,
    lastAnalyzedAt,
    isCached,
    limited,
    fallbackUsed,
    widened,
  } = useSmartMatch(username, token, { userId, preferences, isSupporter });

  const {
    limit: freeRunLimit,
    remaining: freeRunsRemaining,
    applyServerQuota,
    markExhausted,
  } = useSmartMatchQuota(userId, { enabled: !isSupporter });

  const isFreeQuotaExhausted = !isSupporter && (quotaExceeded || freeRunsRemaining <= 0);

  // Sync authoritative quota from the Edge Function response
  useEffect(() => {
    if (serverQuota?.limited) {
      applyServerQuota(serverQuota);
    }
  }, [serverQuota]);

  useEffect(() => {
    if (quotaExceeded) {
      markExhausted(freeRunLimit);
    }
  }, [quotaExceeded, freeRunLimit]);

  const { isRateLimited, remainingCooldown, checkRateLimit, recordAttempt } = useRateLimiter({
    maxAttempts: 2,
    windowMs: 5 * 60 * 1000,
    cooldownMs: 60 * 1000,
  });

  const effectiveRateLimited = isSupporter ? supporterCooldown > 0 : isRateLimited;
  const effectiveCooldownSeconds = isSupporter ? supporterCooldown : remainingCooldown;

  // Countdown timer for Supporter 5s anti-spam cooldown
  useEffect(() => {
    if (supporterCooldown <= 0) return undefined;
    const timer = setInterval(() => {
      setSupporterCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [supporterCooldown]);

  // 1. Load saved preferences from profiles.smart_match_preferences
  useEffect(() => {
    let cancelled = false;
    setPrefsLoading(true);
    fetchSmartMatchPreferences(userId)
      .then((saved) => {
        if (!cancelled) {
          setPreferences(saved);
          setPrefsLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) setPrefsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  // 2. When no preferences are saved (for Supporters immediately, or for Free users once they start),
  //    detect their GitHub profile first to pre-fill the 3-step setup card.
  const needsSetup =
    !prefsLoading && !preferences && (isSupporter || freeSetupStarted);

  const profileDetectStartedForRef = useRef(null);

  useEffect(() => {
    if (!needsSetup || !username || detectedProfile) return;
    const detectKey = `${username}:${userId || "anon"}`;
    if (profileDetectStartedForRef.current === detectKey) return;
    profileDetectStartedForRef.current = detectKey;

    let cancelled = false;
    setDetectingProfile(true);

    const fallbackProfile = {
      username,
      topLanguages: [],
      detectedFrameworks: [],
      techStack: [],
    };

    const timeoutPromise = new Promise((resolve) =>
      setTimeout(() => resolve([null, []]), 12000)
    );

    Promise.race([
      Promise.all([
        extractUserProfile(username, token),
        userId ? fetchUserTechStack(userId) : Promise.resolve([]),
      ]),
      timeoutPromise,
    ])
      .then(([profile, techStack]) => {
        if (cancelled) return;
        const merged = profile
          ? { ...profile, techStack: techStack || [] }
          : { ...fallbackProfile, techStack: techStack || [] };
        setDetectedProfile(merged);
      })
      .catch(() => {
        if (cancelled) return;
        setDetectedProfile(fallbackProfile);
      })
      .finally(() => {
        if (!cancelled) setDetectingProfile(false);
      });

    return () => {
      cancelled = true;
      profileDetectStartedForRef.current = null;
    };
  }, [needsSetup, username, token, userId, detectedProfile]);

  // 3. Auto-run for Supporters once preferences are confirmed and no cached result exists
  useEffect(() => {
    if (
      !prefsLoading &&
      preferences &&
      !editingPrefs &&
      isSupporter &&
      username &&
      !isCached &&
      !loading
    ) {
      fetchMatches(false, { preferencesOverride: preferences });
    }
  }, [prefsLoading, preferences, editingPrefs, isSupporter, username]);

  // 4. Log `matches_shown` funnel event once per Smart Match run
  useEffect(() => {
    if (!runId || !matches || matches.length === 0) return;
    if (trackedRunIdRef.current === runId) return;
    trackedRunIdRef.current = runId;

    trackSmartMatchEvent({
      eventType: "matches_shown",
      runId,
      userId,
      metadata: {
        count: matches.length,
        isSupporter,
        limited,
        widened,
        fallbackUsed,
        stack: preferences?.stack || [],
        workTypes: preferences?.workTypes || [],
        timeBudget: preferences?.timeBudget || null,
        fastMergeOnly: Boolean(preferences?.fastMergeOnly),
      },
    });
  }, [runId, matches, userId, isSupporter, limited, widened, fallbackUsed, preferences]);

  const handleSavePreferences = async (draft) => {
    if (isFreeQuotaExhausted) return;
    if (!isSupporter && !checkRateLimit()) return;
    setSavingPrefs(true);
    try {
      const saved = await saveSmartMatchPreferences(userId, draft);
      setPreferences(saved);
      setEditingPrefs(false);

      trackSmartMatchEvent({
        eventType: "preferences_saved",
        userId,
        metadata: {
          stack: saved.stack,
          workTypes: saved.workTypes,
          timeBudget: saved.timeBudget,
          fastMergeOnly: saved.fastMergeOnly,
        },
      });

      if (isSupporter) {
        setSupporterCooldown(SUPPORTER_COOLDOWN_SECONDS);
      } else {
        recordAttempt();
      }

      refresh({
        preferencesOverride: saved,
        prefetchedProfile: detectedProfile || userProfile || null,
      });
    } finally {
      setSavingPrefs(false);
    }
  };

  const handleRefresh = () => {
    if (isFreeQuotaExhausted) return;
    if (isSupporter) {
      if (supporterCooldown > 0) return;
      setSupporterCooldown(SUPPORTER_COOLDOWN_SECONDS);
    } else {
      if (!checkRateLimit()) return;
      recordAttempt();
    }

    // Pass currently visible issue URLs so Re-analyze returns fresh issues
    const currentlyShownUrls = (matches || []).map((m) => m.url).filter(Boolean);
    refresh({
      preferencesOverride: preferences,
      excludeUrls: currentlyShownUrls,
      prefetchedProfile: userProfile || detectedProfile || null,
    });
  };

  const handleAnalyzeFreePreview = () => {
    if (isFreeQuotaExhausted) return;
    if (!preferences) {
      setFreeSetupStarted(true);
      return;
    }
    if (!checkRateLimit()) return;
    recordAttempt();
    refresh({ preferencesOverride: preferences });
  };

  const handleDismissMatch = async (issue) => {
    const issueUrl = issue.url;
    setLastDismissed({ url: issueUrl, title: issue.title });
    trackSmartMatchEvent({
      eventType: "issue_dismissed",
      runId,
      issueUrl,
      repo: issue.repo,
      userId,
      metadata: { matchScore: issue.matchScore ?? null },
    });
    const nextSet = await recordDismissal({
      userId,
      issue,
      language: issue.language || null,
    });
    setHiddenUrls(new Set(nextSet));
  };

  const handleUndoMatchDismissal = async () => {
    if (!lastDismissed?.url) return;
    const nextSet = await undoDismissal({
      userId,
      issueUrl: lastDismissed.url,
    });
    setHiddenUrls(new Set(nextSet));
    setLastDismissed(null);
  };

  const handleOpenKit = (issue) => {
    trackSmartMatchEvent({
      eventType: "kit_opened",
      runId,
      issueUrl: issue.url,
      repo: issue.repo,
      userId,
      metadata: { matchScore: issue.matchScore ?? null },
    });
    setKitIssue({
      url: issue.url,
      title: issue.title,
      body: issue.body,
      repo: issue.repo,
      language:
        issue.language ||
        userProfile?.topLanguages?.[0]?.language ||
        "",
    });
  };

  const visibleMatches = (matches || []).filter((issue) => !hiddenUrls.has(issue.url));

  const getTimeAgo = (timestamp) => {
    if (!timestamp) return "";
    const seconds = Math.floor((Date.now() - timestamp) / 1000);
    if (seconds < 60) return "just now";
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes}m ago`;
    const hours = Math.floor(minutes / 60);
    return `${hours}h ago`;
  };

  // Initial preferences check
  if (prefsLoading || supporterLoading) {
    return (
      <div className="flex items-center justify-center py-20 text-xs font-mono text-[#8C929C] gap-2">
        <Loader2 className="w-4 h-4 animate-spin text-[#DAFA9C]" />
        Loading Smart Match...
      </div>
    );
  }

  // Free intro or exhausted-quota upgrade gate for non-supporters before matches are loaded
  if (
    !isSupporter &&
    !freeSetupStarted &&
    (!matches || matches.length === 0) &&
    !loading &&
    !editingPrefs
  ) {
    if (isFreeQuotaExhausted) {
      return (
        <div className="py-8">
          <div className="bg-[#141518] border border-[#DAFA9C]/35 rounded-[4px] p-6 sm:p-8 max-w-md mx-auto text-center">
            <div className="w-11 h-11 mx-auto mb-4 rounded-[4px] bg-[#0B0C0E] flex items-center justify-center border border-[#2B2E36] text-[#DAFA9C]">
              <Lock className="w-5 h-5" />
            </div>
            <h3 className="text-lg font-semibold text-[#F4F4F0] mb-2 tracking-tight">
              You&apos;ve used all {freeRunLimit} free full matches
            </h3>
            <p className="text-xs sm:text-sm text-[#A8ADB6] mb-6 leading-relaxed">
              Upgrade to Supporter for unlimited AI Smart Match runs, fresh re-scans, unlimited Contribution Kits, and pre-submit PR diff reviews.
            </p>
            <button
              type="button"
              onClick={() => navigate("/support")}
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-[#DAFA9C] hover:bg-[#C7F275] text-[#0F0F0F] rounded-[4px] font-semibold transition-colors cursor-pointer text-xs min-h-[44px]"
            >
              <Crown className="w-4 h-4" />
              Become a Supporter — $9/mo
            </button>
          </div>
        </div>
      );
    }

    return (
      <div className="py-8">
        <div className="bg-[#141518] border border-[#2B2E36] rounded-[4px] p-6 sm:p-8 max-w-md mx-auto">
          <div className="flex items-center justify-between mb-4">
            <div className="w-11 h-11 rounded-[4px] bg-[#0B0C0E] flex items-center justify-center border border-[#2B2E36] text-[#DAFA9C]">
              <GitPullRequest className="w-5 h-5" />
            </div>
            <span className="text-[11px] font-mono px-2.5 py-1 rounded-[4px] bg-[#0B0C0E] border border-[#DAFA9C]/35 text-[#DAFA9C] tabular-nums">
              {freeRunsRemaining} of {freeRunLimit || FREE_SMART_MATCH_RUNS} free full matches left
            </span>
          </div>

          <h3 className="text-lg font-semibold text-[#F4F4F0] mb-2 tracking-tight">
            AI Smart Matching
          </h3>
          <p className="text-xs sm:text-sm text-[#A8ADB6] mb-5 leading-relaxed">
            Analyze your GitHub repositories, confirm your stack & goal in 10 seconds, and get{" "}
            <span className="text-[#F4F4F0] font-medium">
              {freeRunLimit || FREE_SMART_MATCH_RUNS} full ranked Smart Matches
            </span>{" "}
            free. Supporters unlock unlimited runs and instant re-scans.
          </p>

          <ul className="space-y-2 mb-6">
            {[
              "Full ranked queue (up to 20 issues) on every free run",
              "Pre-fills your stack from your actual GitHub repos",
              "Matches by work type, time budget & repo merge velocity",
            ].map((feature, i) => (
              <li key={i} className="flex items-center gap-2 text-xs text-[#A8ADB6]">
                <Zap className="w-3.5 h-3.5 text-[#DAFA9C] shrink-0" />
                <span>{feature}</span>
              </li>
            ))}
          </ul>

          {preferences && (
            <div className="mb-4 px-3 py-2 rounded-[4px] bg-[#0B0C0E] border border-[#22242A] flex items-center justify-between gap-2 text-xs font-mono text-[#A8ADB6]">
              <span className="truncate">{formatPreferencesSummary(preferences)}</span>
              <button
                type="button"
                onClick={() => setEditingPrefs(true)}
                className="text-[#DAFA9C] hover:underline shrink-0 cursor-pointer"
              >
                Edit
              </button>
            </div>
          )}

          {isRateLimited ? (
            <div className="inline-flex items-center gap-2 text-[#F59E0B] text-xs font-mono mb-2">
              <ShieldAlert className="w-4 h-4" />
              Try again in {remainingCooldown}s
            </div>
          ) : (
            <button
              type="button"
              onClick={handleAnalyzeFreePreview}
              disabled={loading}
              className="w-full flex items-center justify-center gap-2 px-5 py-2.5 bg-[#DAFA9C] hover:bg-[#C7F275] text-[#0F0F0F] rounded-[4px] font-semibold transition-colors cursor-pointer disabled:opacity-50 text-xs min-h-[44px]"
            >
              <GitPullRequest className="w-4 h-4" />
              Run Full Smart Match ({freeRunsRemaining} left)
            </button>
          )}

          <button
            type="button"
            onClick={() => navigate("/support")}
            className="mt-3 block w-full text-center text-xs text-[#8C929C] hover:text-[#F4F4F0] transition-colors cursor-pointer font-mono"
          >
            or unlock unlimited runs — $9/mo
          </button>
        </div>
      </div>
    );
  }

  // Detecting GitHub profile before showing the pre-filled 3-step setup
  if (needsSetup && detectingProfile && !detectedProfile) {
    return (
      <SmartMatchLoadingScreen
        title="Analyzing your GitHub profile"
        subtitle="Scanning your public repositories and manifests so we can pre-fill your Smart Match setup."
      />
    );
  }

  // Detect -> Confirm setup step (first-time or editing)
  if (needsSetup || editingPrefs) {
    return (
      <SmartMatchSetupCard
        detectedProfile={userProfile || detectedProfile}
        initialPreferences={preferences}
        saving={savingPrefs}
        isEditing={Boolean(preferences)}
        onSave={handleSavePreferences}
        onCancel={preferences ? () => setEditingPrefs(false) : null}
      />
    );
  }

  if (loading && (!matches || matches.length === 0)) {
    return <SmartMatchLoadingScreen />;
  }

  if (quotaExceeded && !isSupporter) {
    return (
      <div className="py-8">
        <div className="bg-[#141518] border border-[#DAFA9C]/35 rounded-[4px] p-6 sm:p-8 max-w-md mx-auto text-center">
          <div className="w-11 h-11 mx-auto mb-4 rounded-[4px] bg-[#0B0C0E] flex items-center justify-center border border-[#2B2E36] text-[#DAFA9C]">
            <Lock className="w-5 h-5" />
          </div>
          <h3 className="text-lg font-semibold text-[#F4F4F0] mb-2 tracking-tight">
            You&apos;ve used all {freeRunLimit} free full matches
          </h3>
          <p className="text-xs sm:text-sm text-[#A8ADB6] mb-6 leading-relaxed">
            Upgrade to Supporter for unlimited AI Smart Match runs, instant re-scans, unlimited Contribution Kits, and pre-submit PR diff reviews.
          </p>
          <button
            type="button"
            onClick={() => navigate("/support")}
            className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-[#DAFA9C] hover:bg-[#C7F275] text-[#0F0F0F] rounded-[4px] font-semibold transition-colors cursor-pointer text-xs min-h-[44px]"
          >
            <Crown className="w-4 h-4" />
            Become a Supporter — $9/mo
          </button>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center py-12 bg-[#141518] border border-[#2B2E36] rounded-[4px] px-4">
        <div className="w-12 h-12 rounded-[4px] bg-[#F87171]/10 flex items-center justify-center border border-[#F87171]/30 mb-4">
          <AlertCircle className="w-6 h-6 text-[#F87171]" />
        </div>
        <h3 className="text-base font-semibold text-[#F4F4F0] mb-1.5">Smart Match failed</h3>
        <p className="text-xs text-[#A8ADB6] mb-5 text-center max-w-sm">{error}</p>

        {preferences && (
          <div className="mb-5 px-3.5 py-2 rounded-[4px] bg-[#0B0C0E] border border-[#22242A] text-xs font-mono text-[#A8ADB6]">
            {formatPreferencesSummary(preferences)}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={handleRefresh}
            disabled={loading || effectiveRateLimited}
            className="flex items-center gap-2 px-4 py-2 bg-[#DAFA9C] hover:bg-[#C7F275] text-[#0F0F0F] rounded-[4px] transition-colors cursor-pointer text-xs font-semibold disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            {effectiveRateLimited ? `Wait ${effectiveCooldownSeconds}s` : "Try Again"}
          </button>
          <button
            type="button"
            onClick={() => setEditingPrefs(true)}
            disabled={loading}
            className="flex items-center gap-2 px-4 py-2 bg-[#17181B] border border-[#2B2E36] hover:border-[#3A3E48] text-[#F4F4F0] rounded-[4px] transition-colors cursor-pointer text-xs font-medium disabled:opacity-50"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            Edit Preferences
          </button>
        </div>
      </div>
    );
  }

  return (
    <div>
      {/* Compact Confirmed Summary Bar */}
      {preferences && (
        <div className="bg-[#141518] border border-[#2B2E36] rounded-[4px] p-4 sm:p-5 mb-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start sm:items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-[4px] bg-[#0B0C0E] border border-[#22242A] flex items-center justify-center shrink-0 text-[#DAFA9C]">
                <Target className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs sm:text-sm font-medium text-[#F4F4F0] truncate">
                    {formatPreferencesSummary(preferences)}
                  </span>
                  <button
                    type="button"
                    onClick={() => setEditingPrefs(true)}
                    className="text-xs font-mono text-[#DAFA9C] hover:underline cursor-pointer shrink-0"
                  >
                    (Edit)
                  </button>
                </div>

                {userProfile && (
                  <div className="flex flex-wrap items-center gap-1.5 mt-2">
                    <span className="text-[11px] font-mono text-[#8C929C]">GitHub signals:</span>
                    <span className="text-[11px] font-mono px-2 py-0.5 rounded-[4px] bg-[#17181B] text-[#DAFA9C] border border-[#2B2E36]">
                      {userProfile.experienceLevel}
                    </span>
                    {typeof userProfile.externalPRCount === "number" &&
                      userProfile.externalPRCount > 0 && (
                        <span className="text-[11px] font-mono px-2 py-0.5 rounded-[4px] bg-[#0B0C0E] text-[#34D399] border border-[#34D399]/30 tabular-nums">
                          {userProfile.externalPRCount} external PRs
                        </span>
                      )}
                    {(userProfile.detectedFrameworks || []).slice(0, 4).map((fw) => (
                      <span
                        key={fw}
                        className="text-[11px] font-mono px-2 py-0.5 rounded-[4px] bg-[#0B0C0E] text-[#A8ADB6] border border-[#22242A]"
                      >
                        {fw}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center justify-between sm:justify-end gap-3 pt-3 sm:pt-0 border-t border-[#22242A] sm:border-0 shrink-0">
              {!isSupporter && (
                <span className="text-[11px] font-mono px-2.5 py-1 rounded-[4px] bg-[#0B0C0E] border border-[#2B2E36] text-[#A8ADB6] tabular-nums">
                  {freeRunsRemaining} of {freeRunLimit} free runs left
                </span>
              )}
              {lastAnalyzedAt && (
                <span className="flex items-center gap-1.5 text-xs font-mono text-[#8C929C] tabular-nums">
                  <Clock className="w-3.5 h-3.5" />
                  {getTimeAgo(lastAnalyzedAt)}
                </span>
              )}
              {isFreeQuotaExhausted ? (
                <button
                  type="button"
                  onClick={() => navigate("/support")}
                  className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-[#DAFA9C] hover:bg-[#C7F275] text-[#0F0F0F] rounded-[4px] transition-colors cursor-pointer"
                >
                  <Crown className="w-3.5 h-3.5" />
                  Upgrade for Unlimited
                </button>
              ) : effectiveRateLimited ? (
                <div className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono bg-[#0B0C0E] text-[#F59E0B] border border-[#F59E0B]/30 rounded-[4px] tabular-nums">
                  <ShieldAlert className="w-3.5 h-3.5" />
                  Wait {effectiveCooldownSeconds}s
                </div>
              ) : (
                <button
                  type="button"
                  onClick={handleRefresh}
                  disabled={loading}
                  className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-[#DAFA9C] hover:bg-[#C7F275] text-[#0F0F0F] rounded-[4px] transition-colors cursor-pointer disabled:opacity-50"
                  title="Fetch fresh issues and skip previously shown matches"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
                  {loading ? "Analyzing..." : "Re-analyze"}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {widened && matches && matches.length > 0 && (
        <div className="mb-4 px-3.5 py-2.5 rounded-[4px] bg-[#141518] border border-[#2B2E36] text-xs text-[#A8ADB6] font-mono">
          Few exact matches for that narrow combo — widened to include closely related beginner issues in your stack.
        </div>
      )}

      {fallbackUsed && matches && matches.length > 0 && (
        <div className="mb-4 px-3.5 py-2.5 rounded-[4px] bg-[#141518] border border-[#F59E0B]/30 text-xs text-[#A8ADB6] font-mono">
          AI explanation service timed out — showing deterministic ranking scored by stack fit, goal, repo health, clarity, and claim risk.
        </div>
      )}

      {matches && matches.length > 0 ? (
        <div className="space-y-4">
          {lastDismissed && (
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-[4px] bg-[#141518] border border-[#2B2E36] text-xs text-[#A8ADB6]">
              <EyeOff className="w-3.5 h-3.5 text-[#8C929C] shrink-0" />
              <span className="max-w-[260px] truncate">
                Hidden &ldquo;{lastDismissed.title}&rdquo;
              </span>
              <button
                type="button"
                onClick={handleUndoMatchDismissal}
                className="inline-flex items-center gap-1 text-[#DAFA9C] hover:underline font-medium cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                Undo
              </button>
            </div>
          )}

          {visibleMatches.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
              {visibleMatches.map((issue) => (
                <SmartMatchCard
                  key={issue.id}
                  issue={issue}
                  isBookmarked={bookmarkedIssues?.has(issue.url)}
                  onToggleBookmark={() => onToggleBookmark?.(issue)}
                  onDismiss={() => handleDismissMatch(issue)}
                  onOpenKit={() => handleOpenKit(issue)}
                />
              ))}
            </div>
          ) : (
            <div className="text-center py-12 bg-[#141518] border border-[#2B2E36] rounded-[4px] px-4">
              <p className="text-xs text-[#A8ADB6] mb-3">
                All loaded matches are hidden from your feed.
              </p>
              <button
                type="button"
                onClick={handleRefresh}
                disabled={loading || effectiveRateLimited}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[4px] bg-[#0B0C0E] border border-[#2B2E36] hover:border-[#3A3E48] text-xs text-[#F4F4F0] cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Refresh matches
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="text-center py-16 bg-[#141518] border border-[#2B2E36] rounded-[4px] px-4">
          <GitPullRequest className="w-10 h-10 text-[#DAFA9C] mx-auto mb-3" />
          <h3 className="text-base font-semibold text-[#F4F4F0] mb-1.5">No matches generated yet</h3>
          <p className="text-xs text-[#A8ADB6] mb-5">
            Run a quick scan to rank matching open issues for your confirmed stack and goal.
          </p>
          {effectiveRateLimited && (
            <div className="inline-flex items-center gap-2 text-[#F59E0B] text-xs font-mono mb-4">
              <ShieldAlert className="w-4 h-4" />
              Rate limited — try again in {effectiveCooldownSeconds}s
            </div>
          )}
          <div>
            <button
              type="button"
              onClick={handleRefresh}
              disabled={loading || effectiveRateLimited}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#DAFA9C] hover:bg-[#C7F275] text-[#0F0F0F] rounded-[4px] font-semibold transition-colors cursor-pointer disabled:opacity-50 text-xs"
            >
              {loading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : effectiveRateLimited ? (
                <ShieldAlert className="w-4 h-4" />
              ) : (
                <GitPullRequest className="w-4 h-4" />
              )}
              {loading
                ? "Analyzing..."
                : effectiveRateLimited
                  ? `Wait ${effectiveCooldownSeconds}s`
                  : "Find Matching Issues"}
            </button>
          </div>
        </div>
      )}

      <ContributionKitModal
        issue={kitIssue}
        isOpen={Boolean(kitIssue)}
        onClose={() => setKitIssue(null)}
      />
    </div>
  );
};

const SmartMatchCard = ({ issue, isBookmarked, onToggleBookmark, onDismiss, onOpenKit }) => {
  const matchPercentage = Math.round((issue.matchScore || 0) * 100);

  const getScoreStyle = (pct) => {
    if (pct >= 80) return "text-[#34D399] border-[#34D399]/35 bg-[#34D399]/10";
    if (pct >= 50) return "text-[#F59E0B] border-[#F59E0B]/35 bg-[#F59E0B]/10";
    return "text-[#A8ADB6] border-[#2B2E36] bg-[#0B0C0E]";
  };

  const getFreshness = () => {
    if (issue.created_days_ago != null) {
      if (issue.created_days_ago === 0) return "Today";
      if (issue.created_days_ago === 1) return "1d ago";
      return `${issue.created_days_ago}d ago`;
    }
    if (issue.created_at) {
      const days = Math.floor(
        (Date.now() - new Date(issue.created_at).getTime()) / (1000 * 60 * 60 * 24)
      );
      if (days === 0) return "Today";
      if (days === 1) return "1d ago";
      return `${days}d ago`;
    }
    return null;
  };

  const freshness = getFreshness();
  const starDisplay = formatCompactNumber(issue.repo_stars);

  return (
    <div className="group flex flex-col h-full bg-[#141518] border border-[#2B2E36] hover:border-[#3A3E48] rounded-[4px] p-5 transition-colors">
      <div className="flex items-start justify-between mb-4">
        <div
          className={`flex items-center gap-2 px-2.5 py-1 rounded-[4px] border text-xs font-mono tabular-nums ${getScoreStyle(
            matchPercentage
          )}`}
        >
          <span>MATCH SCORE</span>
          <span className="font-semibold">{matchPercentage}%</span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            aria-label="Not for me"
            title="Hide match & tune recommendations"
            onClick={(e) => {
              e.preventDefault();
              onDismiss?.();
            }}
            className="p-1.5 rounded-[4px] border bg-[#0B0C0E] text-[#8C929C] hover:text-[#F4F4F0] border-[#22242A] hover:border-[#3A3E48] transition-colors cursor-pointer"
          >
            <EyeOff className="w-4 h-4" />
          </button>
          <button
            type="button"
            aria-label={isBookmarked ? "Remove bookmark" : "Bookmark issue"}
            onClick={(e) => {
              e.preventDefault();
              onToggleBookmark?.();
            }}
            className={`p-1.5 rounded-[4px] border transition-colors cursor-pointer ${isBookmarked
                ? "bg-[#F59E0B]/10 text-[#F59E0B] border-[#F59E0B]/40"
                : "bg-[#0B0C0E] text-[#8C929C] hover:text-[#F4F4F0] border-[#22242A] hover:border-[#3A3E48]"
              }`}
          >
            {isBookmarked ? <BookmarkCheck className="w-4 h-4" /> : <Bookmark className="w-4 h-4" />}
          </button>
        </div>
      </div>

      <div className="flex items-center gap-2 mb-2.5 text-xs font-mono text-[#8C929C]">
        <div className="w-5 h-5 rounded-[2px] bg-[#0B0C0E] border border-[#22242A] overflow-hidden shrink-0">
          <img
            src={`https://github.com/${issue.repo.split("/")[0]}.png`}
            alt=""
            className="w-full h-full object-cover"
            onError={(e) => {
              e.target.style.display = "none";
            }}
          />
        </div>
        <span className="text-[#A8ADB6] truncate">{issue.repo}</span>
        {issue._from_community_index && (
          <span
            title="Indexed from a community-submitted repository"
            className="text-[10px] font-mono uppercase tracking-wider px-1.5 py-0.5 rounded-[4px] bg-[#DAFA9C]/10 border border-[#DAFA9C]/35 text-[#DAFA9C] shrink-0"
          >
            Community
          </span>
        )}
        {starDisplay !== null && (
          <span className="flex items-center gap-1 ml-auto tabular-nums">
            <Star className="w-3 h-3 text-[#DAFA9C]" />
            {starDisplay}
          </span>
        )}
        {freshness && (
          <span className="flex items-center gap-1 tabular-nums">
            <Clock className="w-3 h-3" />
            {freshness}
          </span>
        )}
      </div>

      <h3 className="text-[15px] font-semibold text-[#F4F4F0] mb-3 leading-snug line-clamp-2 min-h-[2.5rem] group-hover:text-[#DAFA9C] transition-colors">
        <a
          href={withUTM(issue.url, { medium: "smart_match", content: "title_click" })}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() =>
            trackIssueClick({
              issueUrl: issue.url,
              source: "smart_match",
              repo: issue.repo,
              action: "title_click",
            })
          }
        >
          {issue.title}
        </a>
      </h3>

      {issue.repo_health?.health_summary && (
        <div
          title={`Repo Health Score: ${issue.repo_health.health_score ?? "—"}/100`}
          className="mb-3 px-2.5 py-1.5 rounded-[4px] bg-[#0B0C0E] border border-[#22242A] flex items-center gap-2 text-xs font-mono text-[#A8ADB6] truncate"
        >
          <span
            className={`w-1.5 h-1.5 rounded-full shrink-0 ${issue.repo_health.health_tier === "healthy"
                ? "bg-[#34D399]"
                : issue.repo_health.health_tier === "moderate"
                  ? "bg-[#F59E0B]"
                  : "bg-[#8C929C]"
              }`}
            aria-hidden="true"
          />
          <span className="truncate">{issue.repo_health.health_summary}</span>
        </div>
      )}

      {issue.matchReason && (
        <div className="mb-5 p-3.5 rounded-[4px] bg-[#0B0C0E] border border-[#22242A]">
          <div className="text-xs font-mono text-[#DAFA9C] uppercase tracking-wider mb-1">
            {issue.isAIRanked ? "Why this matches your repos" : "Profile & repo match"}
          </div>
          <p className="text-xs text-[#A8ADB6] leading-relaxed">{issue.matchReason}</p>
        </div>
      )}

      <div className="flex items-center justify-between mt-auto pt-3.5 border-t border-[#22242A] gap-2">
        <div className="flex flex-wrap gap-1.5">
          {issue.taskType && (
            <span className="text-xs font-mono px-2 py-0.5 rounded-[4px] bg-[#0B0C0E] text-[#F4F4F0] border border-[#2B2E36]">
              {issue.taskType}
            </span>
          )}
          {issue.labels?.slice(0, issue.taskType ? 1 : 2).map((label, i) => (
            <span
              key={i}
              className="text-xs font-mono px-2 py-0.5 rounded-[4px] bg-[#0B0C0E] text-[#A8ADB6] border border-[#22242A]"
            >
              {label}
            </span>
          ))}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onOpenKit?.()}
            title="Generate a Contribution Kit for this issue"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[4px] bg-[#0B0C0E] border border-[#2B2E36] text-[#F4F4F0] hover:border-[#DAFA9C]/60 hover:text-[#DAFA9C] transition-colors text-xs font-medium cursor-pointer"
          >
            <Wrench className="w-3 h-3" />
            Kit
          </button>

          <a
            href={withUTM(issue.url, { medium: "smart_match", content: "view_issue_btn" })}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#DAFA9C] hover:underline shrink-0"
            onClick={() =>
              trackIssueClick({
                issueUrl: issue.url,
                source: "smart_match",
                repo: issue.repo,
                action: "view_issue",
              })
            }
          >
            Open Issue
            <ArrowRight className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>
    </div>
  );
};

export default SmartMatchTab;
