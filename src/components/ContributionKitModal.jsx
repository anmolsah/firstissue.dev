import React, { useState, useEffect, useCallback, useRef } from "react";
import { createPortal } from "react-dom";
import { Link, useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import {
  X,
  Wrench,
  Loader2,
  Crown,
  Lock,
  Copy,
  Check,
  FileCode2,
  ListChecks,
  MessageSquarePlus,
  FileText,
  AlertTriangle,
  ShieldCheck,
  ScanLine,
  ExternalLink,
  BotMessageSquare,
  CheckCircle2,
  Database,
} from "lucide-react";
import toast from "react-hot-toast";
import { useAuth } from "../contexts/AuthContext";
import { useSupporter } from "../contexts/SupporterContext";
import { useContributionKit, parseIssueUrl } from "../hooks/useContributionKit";
import { useKitQuota } from "../hooks/queries/useKitQuota";

const CopyButton = ({ text, label = "Copy", compact = false }) => {
  const [copied, setCopied] = useState(false);
  const onCopy = (e) => {
    e?.stopPropagation?.();
    navigator.clipboard.writeText(text || "");
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };
  return (
    <button
      type="button"
      onClick={onCopy}
      aria-label={copied ? "Copied" : label}
      title={copied ? "Copied" : label}
      className={`inline-flex items-center gap-1.5 text-xs font-mono transition-colors cursor-pointer ${
        compact ? "p-1 rounded-[10px] hover:bg-wash" : ""
      } ${copied ? "text-positive" : "text-subtle hover:text-action"}`}
    >
      {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
      {!compact && <span>{copied ? "Copied" : label}</span>}
    </button>
  );
};

const Section = ({ icon, title, action, children }) => (
  <div className="border border-hairline rounded-[10px] bg-surface overflow-hidden">
    <div className="flex items-center justify-between gap-2 px-4 py-2.5 border-b border-hairline bg-tint">
      <div className="flex items-center gap-2 min-w-0">
        {React.createElement(icon, { className: "w-3.5 h-3.5 text-action shrink-0" })}
        <span className="text-xs font-mono uppercase tracking-wider text-ink truncate">
          {title}
        </span>
      </div>
      {action && <div className="flex items-center gap-3 shrink-0">{action}</div>}
    </div>
    <div className="p-4">{children}</div>
  </div>
);

const PreSubmitReview = ({ issue }) => {
  const { isSupporter } = useSupporter();
  const { reviewDiff } = useContributionKit();
  const [diff, setDiff] = useState("");
  const [loading, setLoading] = useState(false);
  const [review, setReview] = useState(null);
  const textareaRef = useRef(null);

  const clearDiff = () => {
    if (loading) return;
    setDiff("");
    setReview(null);
    textareaRef.current?.focus();
  };

  const runReview = async () => {
    if (!diff.trim()) return;
    setLoading(true);
    setReview(null);
    try {
      const parsed = parseIssueUrl(issue.url);
      const { review: result } = await reviewDiff({
        repo: parsed?.repo,
        issueTitle: issue.title,
        diff,
      });
      setReview(result);
    } catch (e) {
      toast.error(e.message || "Review failed. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  if (!isSupporter) {
    return (
      <Section icon={ScanLine} title="Pre-submit diff review">
        <div className="flex flex-col items-center text-center py-3 gap-3">
          <div className="p-2.5 rounded-[10px] border border-warning/30 bg-warning/10 text-warning">
            <Lock className="w-4 h-4" />
          </div>
          <p className="text-xs text-subtle max-w-sm leading-relaxed">
            Paste your <code className="font-mono text-ink">git diff</code> to check conventions, missing tests, and edge cases <span className="text-ink font-semibold">before</span> opening a PR.
          </p>
          <Link
            to="/support"
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-action hover:bg-action-hover text-on-action rounded-[10px] text-xs font-semibold transition-colors"
          >
            <Crown className="w-3.5 h-3.5" />
            Supporter Plan — $9/mo
          </Link>
        </div>
      </Section>
    );
  }

  const verdictStyle = {
    "likely-accept": {
      text: "text-positive",
      bg: "bg-positive/10",
      border: "border-positive/30",
      label: "Likely to be accepted",
    },
    "needs-work": {
      text: "text-warning",
      bg: "bg-warning/10",
      border: "border-warning/30",
      label: "Needs work first",
    },
    "likely-reject": {
      text: "text-danger",
      bg: "bg-danger/10",
      border: "border-danger/30",
      label: "Likely to be rejected",
    },
  };
  const sevStyle = {
    high: "text-danger border-danger/30 bg-danger/10",
    medium: "text-warning border-warning/30 bg-warning/10",
    low: "text-subtle border-line bg-tint",
  };

  return (
    <Section icon={ScanLine} title="Pre-submit diff review">
      <textarea
        ref={textareaRef}
        value={diff}
        onChange={(e) => setDiff(e.target.value)}
        placeholder="Paste your `git diff` output here..."
        aria-label="Paste your git diff"
        rows={5}
        className="w-full bg-well border border-line focus:border-action rounded-[10px] px-3 py-2.5 text-xs font-mono text-ink placeholder-muted focus:outline-none resize-y"
      />
      <div className="flex items-center justify-end gap-2 mt-2.5">
        {diff && (
          <button
            type="button"
            onClick={clearDiff}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-surface border border-line hover:border-edge text-ink rounded-[10px] text-xs font-semibold transition-colors disabled:opacity-40 disabled:pointer-events-none cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
            Clear diff
          </button>
        )}
        <button
          type="button"
          onClick={runReview}
          disabled={loading || !diff.trim()}
          className="inline-flex items-center gap-1.5 px-4 py-2 bg-action hover:bg-action-hover text-on-action rounded-[10px] text-xs font-semibold transition-colors disabled:opacity-40 disabled:pointer-events-none cursor-pointer"
        >
          {loading ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <ScanLine className="w-3.5 h-3.5" />
          )}
          {loading ? "Reviewing..." : "Review diff"}
        </button>
      </div>

      {review && (
        <div className="mt-4 space-y-3">
          {(() => {
            const v = verdictStyle[review.verdict] || verdictStyle["needs-work"];
            return (
              <div
                className={`flex items-center gap-2 px-3 py-2 rounded-[10px] border ${v.border} ${v.bg}`}
              >
                <ShieldCheck className={`w-4 h-4 ${v.text}`} />
                <span className={`text-xs font-semibold ${v.text}`}>
                  {v.label}
                </span>
              </div>
            );
          })()}
          {review.summary && (
            <p className="text-xs text-subtle leading-relaxed">
              {review.summary}
            </p>
          )}
          {Array.isArray(review.findings) && review.findings.length > 0 ? (
            <ul className="space-y-2">
              {review.findings.map((f, i) => (
                <li
                  key={i}
                  className={`flex items-start gap-2 px-3 py-2 rounded-[10px] border text-xs ${
                    sevStyle[f.severity] || sevStyle.low
                  }`}
                >
                  <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                  <span className="text-ink leading-relaxed">{f.note}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-positive flex items-center gap-1.5">
              <Check className="w-3.5 h-3.5" /> No blocking issues detected.
            </p>
          )}
        </div>
      )}
    </Section>
  );
};

const ContributionKitModal = ({ issue, isOpen, onClose }) => {
  const { user } = useAuth();
  const { isSupporter } = useSupporter();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { generateKit } = useContributionKit();
  const { remaining, limit, applyServerQuota, markExhausted } = useKitQuota(
    user?.id,
    { enabled: isOpen && !isSupporter }
  );

  const [loading, setLoading] = useState(false);
  const [kit, setKit] = useState(null);
  const [isCachedHit, setIsCachedHit] = useState(false);
  const [issueMeta, setIssueMeta] = useState(null);
  const [error, setError] = useState(null);
  const [limitReached, setLimitReached] = useState(false);

  const parsedIssue = parseIssueUrl(issue?.url);

  const requestId = useRef(0);
  const load = useCallback(async () => {
    const id = Symbol();
    requestId.current = id;
    if (!issue?.url) return;
    const parsed = parseIssueUrl(issue.url);
    if (!parsed) {
      setLoading(false);
      setKit(null);
      setError(
        "This does not look like a GitHub issue link, so a kit cannot be generated for it."
      );
      return;
    }

    const cacheKey = ["contribution-kit", user?.id || "anon", parsed.repo.toLowerCase(), parsed.issueNumber];
    const cachedClient = queryClient.getQueryData(cacheKey);
    if (cachedClient?.kit) {
      setKit(cachedClient.kit);
      setIsCachedHit(true);
      setIssueMeta(cachedClient.issueMeta || null);
      setError(null);
      setLimitReached(false);
      setLoading(false);
      return;
    }

    setKit(null);
    setLoading(true);
    setError(null);
    setLimitReached(false);
    setIsCachedHit(false);
    setIssueMeta(null);

    try {
      const res = await queryClient.fetchQuery({
        queryKey: cacheKey,
        retry: false,
        queryFn: () => generateKit({
          repo: parsed.repo,
          issueNumber: parsed.issueNumber,
          issueTitle: issue.title,
          issueBody: issue.body,
          issueUrl: issue.url,
        }),
      });
      applyServerQuota(res.quota);
      if (id !== requestId.current) return;
      setKit(res.kit);
      setIsCachedHit(Boolean(res.cached));
      setIssueMeta(res.issueMeta || null);
    } catch (e) {
      if (id !== requestId.current) return;
      if (e.status === 429 && e.code === "monthly_limit_reached") {
        markExhausted(e.limit);
        setLimitReached(true);
      } else {
        setError(e.message || "Something went wrong generating your kit.");
      }
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }, [issue, user?.id, queryClient, generateKit, applyServerQuota, markExhausted]);

  useEffect(() => {
    if (isOpen && issue) {
      load();
    }
    return () => { requestId.current = 0; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, issue?.url, user?.id]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, onClose]);

  const handleCopyAndOpenIssue = () => {
    if (!kit?.claimComment) return;
    navigator.clipboard.writeText(kit.claimComment);
    toast.success("Claim comment copied — paste it on GitHub!");
    if (issue?.url) {
      window.open(`${issue.url}#new_comment_field`, "_blank", "noopener,noreferrer");
    }
  };

  const handleAskFirstMate = () => {
    const repo = parsedIssue?.repo || issue?.repo || "";
    const issueContext = {
      repo,
      issueNumber: parsedIssue?.issueNumber || null,
      issueTitle: issue?.title || "",
      issueUrl: issue?.url || "",
      language: issue?.language || "",
      summary: kit?.summary || "",
      setupSteps: Array.isArray(kit?.setupSteps) ? kit.setupSteps.slice(0, 6) : [],
      filesToTouch: Array.isArray(kit?.filesToTouch)
        ? kit.filesToTouch.slice(0, 6).map((f) => f.path).filter(Boolean)
        : [],
      gotchas: Array.isArray(kit?.gotchas) ? kit.gotchas.slice(0, 4) : [],
      source: "contribution_kit",
    };

    onClose();
    navigate("/firstmate", { state: { issueContext } });
  };

  if (!isOpen) return null;

  const defaultBranch = kit?.defaultBranch || "HEAD";
  const showFreshnessWarning =
    issueMeta && (issueMeta.state === "closed" || issueMeta.assigned);

  return createPortal(
    <div
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="kit-modal-title"
      className="fixed inset-0 z-[100] bg-black/75 flex items-start sm:items-center justify-center p-0 sm:p-4 animate-in-fade"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-2xl bg-paper border border-line sm:rounded-[10px] shadow-2xl flex flex-col max-h-screen sm:max-h-[90vh] overflow-hidden animate-in-pop"
      >
        <div className="flex items-start justify-between gap-3 p-5 border-b border-hairline bg-surface shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2 rounded-[10px] bg-tint border border-line text-action shrink-0">
              <Wrench className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2
                  id="kit-modal-title"
                  className="text-sm font-semibold text-ink"
                >
                  Contribution Kit
                </h2>
                {isCachedHit && kit && !loading && (
                  <span
                    title="Loaded from your saved cache — does not consume a credit"
                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[10px] bg-positive/10 border border-positive/30 text-[10px] font-mono text-positive"
                  >
                    <Database className="w-2.5 h-2.5" />
                    Cached · 0 credits
                  </span>
                )}
              </div>
              <p className="text-xs text-muted truncate max-w-[24rem] mt-0.5">
                {parsedIssue?.repo ? `${parsedIssue.repo} #${parsedIssue.issueNumber} · ` : ""}
                {issue?.title}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Contribution Kit"
            className="p-1.5 rounded-[10px] text-subtle hover:text-ink hover:bg-wash transition-colors shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {!isSupporter && !limitReached && (
            <div className="flex items-center justify-between text-xs text-muted font-mono tabular-nums">
              <span>
                {remaining == null ? "Monthly usage unavailable" : `${remaining} of ${limit} free kit${limit === 1 ? "" : "s"} left this month`}
              </span>
              <Link
                to="/support"
                className="text-action hover:text-action-hover transition-colors"
              >
                Go unlimited -&gt;
              </Link>
            </div>
          )}

          {loading && (
            <div className="flex flex-col items-center justify-center py-16 gap-3">
              <Loader2 className="w-6 h-6 text-action animate-spin" />
              <p className="text-xs font-mono text-subtle text-center">
                Inspecting repository file tree, docs, and manifest...
              </p>
            </div>
          )}

          {limitReached && !loading && (
            <div className="flex flex-col items-center text-center py-12 gap-4">
              <div className="p-3 rounded-[10px] border border-warning/30 bg-warning/10 text-warning">
                <Lock className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-semibold text-ink">
                  Monthly free kit limit reached
                </h3>
                <p className="text-xs text-subtle max-w-sm leading-relaxed">
                  You&apos;ve used all {limit} free kits this month. Allowances reset on the 1st of each month, and any kit you already generated stays free to reopen.
                </p>
              </div>
              <Link
                to="/support"
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-action hover:bg-action-hover text-on-action rounded-[10px] text-xs font-semibold transition-colors"
              >
                <Crown className="w-3.5 h-3.5" /> Supporter Plan — $9/mo
              </Link>
            </div>
          )}

          {error && !loading && (
            <div className="flex flex-col items-center text-center py-12 gap-4">
              <div className="p-3 rounded-[10px] border border-danger/30 bg-danger/10 text-danger">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <p className="text-xs text-subtle max-w-sm leading-relaxed">
                {error}
              </p>
              <button
                type="button"
                onClick={load}
                className="px-4 py-2 bg-surface border border-line hover:border-edge text-ink rounded-[10px] text-xs font-semibold transition-colors cursor-pointer"
              >
                Retry
              </button>
            </div>
          )}

          {kit && !loading && (
            <>
              {showFreshnessWarning && (
                <div className="flex items-start gap-2.5 p-3.5 rounded-[10px] bg-warning/10 border border-warning/35 text-xs text-ink">
                  <AlertTriangle className="w-4 h-4 text-warning shrink-0 mt-0.5" />
                  <p className="leading-relaxed">
                    <span className="font-semibold text-warning">Heads up:</span>{" "}
                    {issueMeta.state === "closed"
                      ? "This issue is now closed on GitHub."
                      : "This issue already has an assignee on GitHub."}{" "}
                    Double-check the thread before investing time.
                  </p>
                </div>
              )}

              {kit.summary && (
                <Section icon={FileText} title="Issue summary">
                  <p className="text-xs text-ink leading-relaxed">
                    {kit.summary}
                  </p>
                </Section>
              )}

              {Array.isArray(kit.setupSteps) && kit.setupSteps.length > 0 && (
                <Section
                  icon={ListChecks}
                  title="Local setup steps"
                  action={
                    <CopyButton
                      text={kit.setupSteps.join("\n")}
                      label="Copy all"
                    />
                  }
                >
                  <ol className="space-y-2">
                    {kit.setupSteps.map((step, i) => (
                      <li
                        key={i}
                        className="flex items-start justify-between gap-2.5 text-xs text-ink leading-relaxed bg-well border border-hairline rounded-[10px] px-2.5 py-2"
                      >
                        <div className="flex gap-2.5 min-w-0">
                          <span className="shrink-0 w-5 h-5 rounded-[10px] bg-surface border border-line text-[11px] font-mono text-action flex items-center justify-center tabular-nums">
                            {i + 1}
                          </span>
                          <span className="font-mono break-all pt-0.5">{step}</span>
                        </div>
                        <div className="shrink-0">
                          <CopyButton text={step} label={`Copy step ${i + 1}`} compact />
                        </div>
                      </li>
                    ))}
                  </ol>
                </Section>
              )}

              {Array.isArray(kit.filesToTouch) &&
                kit.filesToTouch.length > 0 && (
                  <Section
                    icon={FileCode2}
                    title="Candidate files"
                    action={
                      kit.treeVerified ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-mono text-positive">
                          <CheckCircle2 className="w-3 h-3" />
                          Tree-checked
                        </span>
                      ) : null
                    }
                  >
                    <ul className="space-y-2.5">
                      {kit.filesToTouch.map((f, i) => {
                        const encodedBranch = defaultBranch
                          .split("/")
                          .map(encodeURIComponent)
                          .join("/");
                        const encodedPath = f.path
                          .split("/")
                          .map(encodeURIComponent)
                          .join("/");
                        const fileUrl =
                          f.verified && parsedIssue?.repo
                            ? `https://github.com/${parsedIssue.repo}/${
                                f.kind === "dir" ? "tree" : "blob"
                              }/${encodedBranch}/${encodedPath}`
                            : null;
                        return (
                          <li key={i} className="text-xs">
                            <div className="flex flex-wrap items-center gap-2">
                              {fileUrl ? (
                                <a
                                  href={fileUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1.5 px-2 py-0.5 bg-well border border-line hover:border-action/60 rounded-[10px] text-xs text-action font-mono transition-colors break-all"
                                >
                                  <span>{f.path}</span>
                                  <ExternalLink className="w-3 h-3 shrink-0 opacity-75" />
                                </a>
                              ) : (
                                <code className="px-2 py-0.5 bg-well border border-line rounded-[10px] text-xs text-action font-mono break-all">
                                  {f.path}
                                </code>
                              )}
                              {f.verified && (
                                <span className="text-[10px] font-mono text-positive bg-positive/10 border border-positive/30 px-1.5 py-0.5 rounded-[10px]">
                                  Verified
                                </span>
                              )}
                            </div>
                            <p className="text-subtle mt-1 leading-relaxed">
                              {f.reason}
                            </p>
                          </li>
                        );
                      })}
                    </ul>
                  </Section>
                )}

              {kit.claimComment && (
                <Section
                  icon={MessageSquarePlus}
                  title="Claim comment"
                  action={
                    <>
                      <CopyButton text={kit.claimComment} />
                      {issue?.url && (
                        <button
                          type="button"
                          onClick={handleCopyAndOpenIssue}
                          className="inline-flex items-center gap-1 text-xs font-mono text-action hover:text-action-hover transition-colors cursor-pointer"
                        >
                          <span>Copy &amp; Open</span>
                          <ExternalLink className="w-3 h-3" />
                        </button>
                      )}
                    </>
                  }
                >
                  <p className="text-xs text-ink leading-relaxed whitespace-pre-wrap">
                    {kit.claimComment}
                  </p>
                </Section>
              )}

              {kit.prDescription && (
                <Section
                  icon={FileText}
                  title="PR description template"
                  action={<CopyButton text={kit.prDescription} />}
                >
                  <pre className="text-xs text-ink bg-well border border-hairline p-3 rounded-[10px] leading-relaxed whitespace-pre-wrap font-mono">
                    {kit.prDescription}
                  </pre>
                </Section>
              )}

              {Array.isArray(kit.gotchas) && kit.gotchas.length > 0 && (
                <Section icon={AlertTriangle} title="Repo gotchas">
                  <ul className="space-y-2">
                    {kit.gotchas.map((g, i) => (
                      <li
                        key={i}
                        className="flex items-start gap-2 text-xs text-ink leading-relaxed"
                      >
                        <AlertTriangle className="w-3.5 h-3.5 text-warning mt-0.5 shrink-0" />
                        <span>{g}</span>
                      </li>
                    ))}
                  </ul>
                </Section>
              )}

              <PreSubmitReview key={issue.url} issue={issue} />
            </>
          )}
        </div>

        {/* Sticky Action Footer — direct handoff to GitHub & FirstMate */}
        {!loading && (kit || parsedIssue) && (
          <div className="flex flex-wrap items-center justify-between gap-2.5 px-5 py-3.5 border-t border-hairline bg-surface shrink-0">
            {issue?.url ? (
              <a
                href={issue.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[10px] bg-well border border-line hover:border-edge text-xs font-medium text-subtle hover:text-ink transition-colors"
              >
                <span>Open on GitHub</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            ) : (
              <span />
            )}

            <button
              type="button"
              onClick={handleAskFirstMate}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] bg-action hover:bg-action-hover text-on-action text-xs font-semibold transition-colors cursor-pointer"
            >
              <BotMessageSquare className="w-3.5 h-3.5" />
              <span>Stuck on Git or setup? Ask FirstMate</span>
            </button>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
};

export default ContributionKitModal;
