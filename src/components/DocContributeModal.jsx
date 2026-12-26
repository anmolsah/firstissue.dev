import React, { useState, useEffect, useRef } from "react";
import {
  X,
  Copy,
  Check,
  GitPullRequest,
  ExternalLink,
  FileCode2,
  BookOpen,
} from "lucide-react";

const DOC_ARTICLE_TEMPLATE = `---
title: "Your Guide Title"
description: "One-line summary of what the reader will learn."
readTime: "6 min read"
updated: "2026-11-28"
difficulty: "Beginner"
order: 10
---

## Overview

Introduce the topic clearly and explain when a contributor needs it.

> [!INFO] Helpful Context
> Use callouts for key notes, tips (> [!TIP]), warnings (> [!WARNING]), or critical steps (> [!CRITICAL]).

## Step-by-Step Guide

1. First actionable step
2. Second actionable step
3. How to verify the result locally

\`\`\`bash
# Example command with clear flags
git status
\`\`\`

## Common Pitfalls

- Explain what to avoid and how to recover safely.
`;

const DocContributeModal = ({ isOpen, onClose, section, article }) => {
  const [copyStatus, setCopyStatus] = useState(null);
  const attemptRef = useRef(0);
  const timerRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  // Closing the dialog drops any pending copy result.
  useEffect(() => {
    if (!isOpen) return;
    return () => {
      attemptRef.current += 1;
      clearTimeout(timerRef.current);
      setCopyStatus(null);
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const filePath = `firstissue-doc/${section}/${article}.md`;
  const editOnGitHubUrl = `https://github.com/anmolsah/firstissue.dev/edit/main/${filePath}`;
  const docsReadmeUrl = `https://github.com/anmolsah/firstissue.dev/blob/main/firstissue-doc/README.md`;
  const newPrUrl = `https://github.com/anmolsah/firstissue.dev/compare?expand=1&template=docs.md`;

  const branchCmd = `git checkout -b docs/${section}-${article}`;
  const prCommands = `git clone https://github.com/<your-username>/firstissue.dev.git
cd firstissue.dev
${branchCmd}
# Edit ${filePath} (or add a new .md file in firstissue-doc/${section}/)
npm install && npm run dev
node --test src/utils/__tests__/docMarkdownParser.test.js
git add firstissue-doc/
git commit -m "docs(${section}): improve ${article}"
git push -u origin docs/${section}-${article}`;

  const copyText = async (text, key) => {
    const attempt = ++attemptRef.current;
    clearTimeout(timerRef.current);
    setCopyStatus(null);

    let ok = true;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      ok = false;
    }
    if (attempt !== attemptRef.current) return;

    setCopyStatus({ key, ok });
    if (ok) timerRef.current = setTimeout(() => setCopyStatus(null), 2000);
  };

  const isCopied = (key) => copyStatus?.key === key && copyStatus.ok;

  const renderCopyError = (key) =>
    copyStatus?.key === key && !copyStatus.ok ? (
      <p role="alert" className="text-[11px] text-ink">
        Copy failed. Try again, or select the text below and copy it manually.
      </p>
    ) : null;

  return (
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/75"
      role="dialog"
      aria-modal="true"
      aria-labelledby="contribute-doc-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="bg-surface border border-line rounded-[10px] w-full max-w-2xl shadow-2xl flex flex-col max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 p-5 border-b border-hairline bg-paper shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-8 h-8 rounded-[10px] bg-tint border border-line flex items-center justify-center text-action shrink-0">
              <GitPullRequest className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2
                id="contribute-doc-modal-title"
                className="text-xs font-mono font-bold text-ink uppercase tracking-wider"
              >
                Contribute to this doc
              </h2>
              <p className="text-[11px] font-mono text-muted truncate mt-0.5">
                {filePath}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close contribute dialog"
            className="p-1.5 text-subtle hover:text-ink hover:bg-wash rounded-[10px] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-5 overflow-y-auto flex-1 text-xs">
          {/* Quick Actions */}
          <div className="flex flex-wrap gap-2.5">
            <a
              href={editOnGitHubUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-3.5 py-2 bg-action hover:bg-action-hover text-on-action rounded-[10px] font-semibold transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Edit this file on GitHub
            </a>
            <a
              href={docsReadmeUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-3.5 py-2 bg-tint hover:bg-wash border border-line text-ink rounded-[10px] font-semibold transition-colors"
            >
              <BookOpen className="w-3.5 h-3.5 text-action" />
              Full Docs Guide
            </a>
            <a
              href={newPrUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-3.5 py-2 bg-tint hover:bg-wash border border-line text-subtle hover:text-ink rounded-[10px] font-semibold transition-colors"
            >
              <GitPullRequest className="w-3.5 h-3.5 text-positive" />
              Open Docs PR
            </a>
          </div>

          {/* Step-by-step PR Guidance */}
          <div className="bg-well border border-hairline rounded-[10px] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-mono font-bold text-ink uppercase tracking-wider text-[11px]">
                How to Raise a PR
              </h3>
              <button
                type="button"
                onClick={() => copyText(prCommands, "pr-cmds")}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-surface hover:bg-wash border border-line rounded-[10px] text-[11px] font-mono text-subtle hover:text-ink transition-colors cursor-pointer"
              >
                {isCopied("pr-cmds") ? (
                  <>
                    <Check className="w-3 h-3 text-positive" />
                    <span className="text-positive">Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3" />
                    <span>Copy Commands</span>
                  </>
                )}
              </button>
            </div>
            {renderCopyError("pr-cmds")}

            <ol className="list-decimal pl-4 space-y-1.5 text-subtle leading-relaxed">
              <li>
                <strong className="text-ink">Fork &amp; branch:</strong> Fork{" "}
                <code className="text-action font-mono">anmolsah/firstissue.dev</code> and create a branch like{" "}
                <code className="text-action font-mono">docs/{section}-{article}</code>.
              </li>
              <li>
                <strong className="text-ink">Edit or add Markdown:</strong> Update{" "}
                <code className="text-ink font-mono">{filePath}</code> or add a new{" "}
                <code className="text-ink font-mono">.md</code> file inside{" "}
                <code className="text-ink font-mono">firstissue-doc/{section}/</code>.
              </li>
              <li>
                <strong className="text-ink">Test locally:</strong> Run{" "}
                <code className="text-action font-mono">npm run dev</code> to preview the page and{" "}
                <code className="text-action font-mono">node --test src/utils/__tests__/docMarkdownParser.test.js</code>{" "}
                to validate frontmatter and blocks.
              </li>
              <li>
                <strong className="text-ink">Raise the PR:</strong> Commit with a clear message (e.g.{" "}
                <code className="text-ink font-mono">docs({section}): improve {article}</code>), push to your fork, and open a PR against <code className="text-ink font-mono">main</code>.
              </li>
            </ol>

            <pre className="p-3 bg-surface border border-hairline rounded-[10px] font-mono text-[11px] text-subtle overflow-x-auto leading-relaxed">
              <code>{prCommands}</code>
            </pre>
          </div>

          {/* Markdown Article Template */}
          <div className="bg-well border border-hairline rounded-[10px] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-mono font-bold text-ink uppercase tracking-wider text-[11px] flex items-center gap-1.5">
                <FileCode2 className="w-3.5 h-3.5 text-action" />
                New Doc Template (firstissue-doc/_template.md)
              </h3>
              <button
                type="button"
                onClick={() => copyText(DOC_ARTICLE_TEMPLATE, "template")}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-surface hover:bg-wash border border-line rounded-[10px] text-[11px] font-mono text-subtle hover:text-ink transition-colors cursor-pointer"
              >
                {isCopied("template") ? (
                  <>
                    <Check className="w-3 h-3 text-positive" />
                    <span className="text-positive">Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3" />
                    <span>Copy Template</span>
                  </>
                )}
              </button>
            </div>
            {renderCopyError("template")}

            <pre className="p-3 bg-surface border border-hairline rounded-[10px] font-mono text-[11px] text-ink/90 overflow-x-auto leading-relaxed max-h-56 overflow-y-auto">
              <code>{DOC_ARTICLE_TEMPLATE}</code>
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
};

export default DocContributeModal;
