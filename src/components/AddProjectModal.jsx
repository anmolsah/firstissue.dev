import React, { useState, useEffect } from "react";
import {
  X,
  Plus,
  Github,
  GitPullRequest,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Copy,
  Check,
  ExternalLink,
  ShieldCheck,
} from "lucide-react";
import { supabase } from "../lib/supabase";

const CATEGORIES = [
  "DevTools",
  "AI/ML",
  "Frontend",
  "Backend",
  "Infrastructure",
  "Data",
  "Security",
  "Mobile",
  "Other",
];

function extractSlugForPreview(raw) {
  const trimmed = String(raw || "").trim().replace(/\/+$/, "").replace(/\.git$/i, "");
  const urlMatch = trimmed.match(/github\.com\/([a-zA-Z0-9._-]+)\/([a-zA-Z0-9._-]+)/i);
  if (urlMatch) return `${urlMatch[1]}/${urlMatch[2]}`;
  if (/^[a-zA-Z0-9._-]+\/[a-zA-Z0-9._-]+$/.test(trimmed)) return trimmed;
  return "owner/repository";
}

const AddProjectModal = ({ isOpen, onClose, user, onSubmitted }) => {
  const [mode, setMode] = useState("in-app"); // 'in-app' | 'pr'
  const [repoUrl, setRepoUrl] = useState("");
  const [category, setCategory] = useState("DevTools");
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);
  const [copiedJson, setCopiedJson] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const previewSlug = extractSlugForPreview(repoUrl);
  const prJsonSnippet = JSON.stringify(
    {
      repo: previewSlug,
      category,
      language: "TypeScript",
      description: note.trim() || "Short description of your open-source project.",
    },
    null,
    2
  );

  const editRegistryUrl =
    "https://github.com/anmolsah/firstissue.dev/edit/main/data/community-projects.json";
  const openPrUrl =
    "https://github.com/anmolsah/firstissue.dev/compare?expand=1&template=add-project.md";

  const handleInAppSubmit = async (e) => {
    e.preventDefault();
    if (!repoUrl.trim()) {
      setError("Please enter a GitHub repository URL or owner/repo.");
      return;
    }

    setSubmitting(true);
    setError("");
    setResult(null);

    try {
      const { data, error: fnErr } = await supabase.functions.invoke("submit-project", {
        body: {
          repoUrl: repoUrl.trim(),
          category,
          note: note.trim(),
        },
      });

      if (fnErr) {
        let message = fnErr.message || "Submission failed";
        try {
          if (fnErr.context && typeof fnErr.context.json === "function") {
            const body = await fnErr.context.json();
            if (body?.error) message = body.error;
          }
        } catch {
          // keep fallback message
        }
        throw new Error(message);
      }

      if (data?.error) {
        throw new Error(data.error);
      }

      setResult(data);
      setRepoUrl("");
      setNote("");
      onSubmitted?.(data);
    } catch (err) {
      setError(err.message || "Could not submit repository. Try the GitHub PR tab as an alternative.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyJson = () => {
    navigator.clipboard.writeText(prJsonSnippet);
    setCopiedJson(true);
    setTimeout(() => setCopiedJson(false), 2000);
  };

  return (
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/75"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-project-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="bg-[#141518] border border-[#2B2E36] rounded-[4px] w-full max-w-xl shadow-2xl flex flex-col max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 p-5 border-b border-[#22242A] bg-[#0F0F0F] shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-[4px] bg-[#17181B] border border-[#2B2E36] flex items-center justify-center text-[#DAFA9C] shrink-0">
              <Plus className="w-4 h-4" />
            </div>
            <div>
              <h2
                id="add-project-modal-title"
                className="text-xs font-mono font-bold text-[#F4F4F0] uppercase tracking-wider"
              >
                Add Your Project
              </h2>
              <p className="text-xs text-[#8C929C] mt-0.5">
                List a beginner-friendly open-source repository on FirstIssue.dev
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close add project modal"
            className="p-1.5 text-[#A8ADB6] hover:text-[#F4F4F0] hover:bg-[#1C1E23] rounded-[4px] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Submission Method Tabs */}
        <div className="px-5 pt-4 bg-[#0F0F0F] border-b border-[#22242A] flex gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              setMode("in-app");
              setError("");
            }}
            className={`px-3 py-2 text-xs font-mono font-semibold border-b-2 -mb-[1px] transition-colors flex items-center gap-1.5 cursor-pointer ${
              mode === "in-app"
                ? "border-[#DAFA9C] text-[#F4F4F0]"
                : "border-transparent text-[#8C929C] hover:text-[#F4F4F0]"
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5 text-[#34D399]" />
            Submit In-App (Instant)
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("pr");
              setError("");
            }}
            className={`px-3 py-2 text-xs font-mono font-semibold border-b-2 -mb-[1px] transition-colors flex items-center gap-1.5 cursor-pointer ${
              mode === "pr"
                ? "border-[#DAFA9C] text-[#F4F4F0]"
                : "border-transparent text-[#8C929C] hover:text-[#F4F4F0]"
            }`}
          >
            <GitPullRequest className="w-3.5 h-3.5 text-[#DAFA9C]" />
            Submit via GitHub PR
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto flex-1 space-y-4 text-xs">
          {mode === "in-app" ? (
            <form onSubmit={handleInAppSubmit} className="space-y-4">
              {!user && (
                <div className="p-3 bg-[#F59E0B]/10 border border-[#F59E0B]/30 rounded-[4px] text-[#F59E0B]">
                  Sign in with GitHub to use instant in-app verification, or switch to{" "}
                  <strong>Submit via GitHub PR</strong>.
                </div>
              )}

              {error && (
                <div className="p-3 bg-[#F87171]/10 border border-[#F87171]/30 rounded-[4px] text-[#F87171] flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              {result && (
                <div
                  className={`p-4 rounded-[4px] border space-y-2.5 ${
                    result.status === "approved"
                      ? "bg-[#34D399]/10 border-[#34D399]/30"
                      : "bg-[#F59E0B]/10 border-[#F59E0B]/30"
                  }`}
                >
                  <div className="flex items-center gap-2 font-semibold text-[#F4F4F0]">
                    <CheckCircle2
                      className={`w-4 h-4 ${
                        result.status === "approved" ? "text-[#34D399]" : "text-[#F59E0B]"
                      }`}
                    />
                    <span>{result.message}</span>
                  </div>
                  {result.quality_checks && (
                    <div className="grid grid-cols-2 gap-1.5 pt-2 border-t border-[#22242A] font-mono text-[11px]">
                      <CheckRow
                        ok={result.quality_checks.has_open_issues ?? result.quality_checks.has_beginner_issues}
                        label={`Open issues (${result.quality_checks.open_issues_count ?? result.quality_checks.good_first_issue_count ?? 0})`}
                      />
                      <CheckRow ok={result.quality_checks.has_readme} label="README.md" />
                      <CheckRow ok={result.quality_checks.recently_active} label="Active (≤6 mo)" />
                      <CheckRow ok={result.quality_checks.has_license} label="OSI License" />
                    </div>
                  )}
                </div>
              )}

              <div>
                <label
                  htmlFor="submit-repo-url"
                  className="block font-semibold text-[#A8ADB6] uppercase tracking-wider mb-1.5"
                >
                  GitHub Repository <span className="text-[#DAFA9C]">*</span>
                </label>
                <div className="relative">
                  <Github className="w-4 h-4 text-[#8C929C] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="submit-repo-url"
                    type="text"
                    value={repoUrl}
                    onChange={(e) => setRepoUrl(e.target.value)}
                    placeholder="https://github.com/owner/repo or owner/repo"
                    className="w-full pl-9 pr-3 py-2.5 bg-[#0B0C0E] border border-[#2B2E36] rounded-[4px] text-[#F4F4F0] placeholder-[#8C929C] focus:outline-none focus:border-[#DAFA9C] transition-colors"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="submit-repo-category"
                  className="block font-semibold text-[#A8ADB6] uppercase tracking-wider mb-1.5"
                >
                  Category
                </label>
                <select
                  id="submit-repo-category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full px-3 py-2.5 bg-[#0B0C0E] border border-[#2B2E36] rounded-[4px] text-[#F4F4F0] focus:outline-none focus:border-[#DAFA9C] transition-colors"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="submit-repo-note"
                  className="block font-semibold text-[#A8ADB6] uppercase tracking-wider mb-1.5"
                >
                  Note for Contributors{" "}
                  <span className="font-normal lowercase text-[#8C929C]">(optional)</span>
                </label>
                <textarea
                  id="submit-repo-note"
                  rows={2}
                  maxLength={300}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="e.g., Great TypeScript starter issues in packages/cli"
                  className="w-full px-3 py-2 bg-[#0B0C0E] border border-[#2B2E36] rounded-[4px] text-[#F4F4F0] placeholder-[#8C929C] focus:outline-none focus:border-[#DAFA9C] transition-colors resize-none"
                />
              </div>

              <div className="p-3 bg-[#0B0C0E] border border-[#22242A] rounded-[4px] text-[#8C929C] space-y-1">
                <p className="font-mono font-semibold text-[#A8ADB6] text-[11px] uppercase tracking-wider">
                  Auto-Approval Criteria
                </p>
                <p>
                  Public, non-archived &amp; active (pushed in the last 6 months), with a{" "}
                  <code className="text-[#DAFA9C]">README</code> and at least{" "}
                  <strong className="text-[#F4F4F0]">3 open issues</strong>. Approved repositories appear immediately in the Community tab and their open unassigned issues are indexed into Explore automatically.
                </p>
              </div>

              <div className="flex justify-end gap-3 pt-2 border-t border-[#22242A]">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 bg-[#17181B] hover:bg-[#1C1E23] border border-[#2B2E36] text-[#A8ADB6] hover:text-[#F4F4F0] rounded-[4px] font-semibold transition-colors cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={submitting || !user}
                  className="inline-flex items-center gap-2 px-4 py-2 bg-[#DAFA9C] hover:bg-[#C7F275] text-[#0F0F0F] rounded-[4px] font-semibold transition-colors disabled:opacity-50 cursor-pointer"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Verifying on GitHub...
                    </>
                  ) : (
                    <>
                      <Plus className="w-3.5 h-3.5" />
                      Verify &amp; Submit Project
                    </>
                  )}
                </button>
              </div>
            </form>
          ) : (
            <div className="space-y-4">
              <p className="text-[#A8ADB6] leading-relaxed">
                Prefer contributing via Git? Add your repository to{" "}
                <code className="text-[#DAFA9C] font-mono">data/community-projects.json</code> and open a Pull Request—great for earning a merged OSS contribution too!
              </p>

              <div className="bg-[#0B0C0E] border border-[#22242A] rounded-[4px] p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] font-bold text-[#F4F4F0] uppercase tracking-wider">
                    Entry for data/community-projects.json
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyJson}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-[#141518] hover:bg-[#1C1E23] border border-[#2B2E36] rounded-[4px] text-[11px] font-mono text-[#A8ADB6] hover:text-[#F4F4F0] transition-colors cursor-pointer"
                  >
                    {copiedJson ? (
                      <>
                        <Check className="w-3 h-3 text-[#34D399]" />
                        <span className="text-[#34D399]">Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" />
                        <span>Copy JSON</span>
                      </>
                    )}
                  </button>
                </div>
                <pre className="p-3 bg-[#141518] border border-[#22242A] rounded-[4px] font-mono text-[11px] text-[#F4F4F0]/90 overflow-x-auto leading-relaxed">
                  <code>{prJsonSnippet}</code>
                </pre>
              </div>

              <ol className="list-decimal pl-4 space-y-1.5 text-[#A8ADB6]">
                <li>Click <strong className="text-[#F4F4F0]">Edit Registry on GitHub</strong> below (GitHub forks automatically).</li>
                <li>Append your JSON object to the array in <code className="text-[#F4F4F0] font-mono">data/community-projects.json</code>.</li>
                <li>Open a Pull Request using the <strong className="text-[#F4F4F0]">Add Project</strong> PR template.</li>
              </ol>

              <div className="flex flex-wrap gap-2.5 pt-2 border-t border-[#22242A]">
                <a
                  href={editRegistryUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-4 py-2 bg-[#DAFA9C] hover:bg-[#C7F275] text-[#0F0F0F] rounded-[4px] font-semibold transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Edit Registry on GitHub
                </a>
                <a
                  href={openPrUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-4 py-2 bg-[#17181B] hover:bg-[#1C1E23] border border-[#2B2E36] text-[#F4F4F0] rounded-[4px] font-semibold transition-colors"
                >
                  <GitPullRequest className="w-3.5 h-3.5 text-[#34D399]" />
                  Open Add-Project PR
                </a>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

const CheckRow = ({ ok, label }) => (
  <div className={`flex items-center gap-1.5 ${ok ? "text-[#34D399]" : "text-[#F59E0B]"}`}>
    <span>{ok ? "✓" : "•"}</span>
    <span>{label}</span>
  </div>
);

export default AddProjectModal;
