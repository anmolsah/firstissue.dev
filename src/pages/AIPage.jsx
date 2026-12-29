import { readFirstMateResponse } from "../services/firstMateResponse";
import { issuePath } from "../utils/issueDeepLink";
import { badgeSummaryKey } from "../services/badgeCredentials";
import { Companion } from "../components/Valley";
import React, { useState, useEffect, useRef } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import {
  Send,
  Bot,
  User,
  ChevronRight,
  Lock,
  Plus,
  Trash2,
  ExternalLink,
  Copy,
  Check,
  Pencil,
  Crown,
  ThumbsUp,
  ThumbsDown,
  Sparkles,
  Lightbulb,
  Loader2,
  X,
  Wrench,
  GitPullRequest,
  Rocket,
  Star,
  Globe,
  MessageSquare,
  Compass,
} from "lucide-react";
import toast from "react-hot-toast";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "../contexts/AuthContext";
import { useSupporter } from "../contexts/SupporterContext";
import { useCopilotQuota } from "../hooks/queries/useCopilotQuota";
import { taughtFirstMateKeys } from "../hooks/queries/useHasTaughtFirstMate";
import { supabase } from "../lib/supabase";
import {
  fetchChatHistory,
  createChat as createChatDB,
  updateChatMessages,
  renameChat as renameChatDB,
  deleteChat as deleteChatDB,
} from "../services/chatHistoryService";
import {
  recordAiFeedback,
  findMatchingLearnedContext,
  setMessageFeedback,
} from "../services/aiLearningService";
import AppSidebar from "../components/AppSidebar";
import MobileBottomNav from "../components/MobileBottomNav";
import BrandMark from "../components/BrandMark";

// Code block component with copy feedback
const CodeBlock = ({ language, code }) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="my-3 font-mono text-xs bg-well text-ink rounded-[10px] border border-line overflow-hidden">
      <div className="flex justify-between items-center bg-surface px-3 py-1.5 border-b border-hairline">
        <span className="text-[11px] text-muted font-semibold uppercase tracking-wider">
          {language || "code"}
        </span>
        <button
          type="button"
          onClick={handleCopy}
          aria-label={`Copy ${language || "code"} snippet`}
          className={`flex items-center gap-1 text-[11px] transition-colors cursor-pointer ${
            copied ? "text-positive" : "text-subtle hover:text-ink"
          }`}
        >
          {copied ? (
            <>
              <Check className="w-3 h-3" />
              <span>Copied</span>
            </>
          ) : (
            <>
              <Copy className="w-3 h-3" />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>
      <pre className="p-3 overflow-x-auto select-text">
        <code>{code}</code>
      </pre>
    </div>
  );
};

const parseInlineElements = (text) => {
  if (typeof text !== "string") return text;

  const parts = text.split(/(\*\*.*?\*\*)/g);
  let elements = parts.map((part, i) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return (
        <strong key={`bold-${i}`} className="font-bold text-ink">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return part;
  });

  elements = elements.flatMap((el) => {
    if (typeof el !== "string") return [el];
    const split = el.split(/(\[.*?\]\(.*?\))/g);
    return split.map((sub, k) => {
      if (sub.startsWith("[") && sub.endsWith(")") && sub.includes("](")) {
        const match = sub.match(/\[(.*?)\]\((.*?)\)/);
        if (match) {
          const [, linkText, url] = match;
          return (
            <a
              key={`link-${k}`}
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              className="text-action hover:text-action-hover underline underline-offset-2 decoration-action/40 hover:decoration-action transition-colors"
            >
              {linkText}
            </a>
          );
        }
      }
      return sub;
    });
  });

  elements = elements.flatMap((el) => {
    if (typeof el !== "string") return [el];
    const split = el.split(/(`.*?`)/g);
    return split.map((sub, j) => {
      if (sub.startsWith("`") && sub.endsWith("`")) {
        return (
          <code
            key={`code-${j}`}
            className="px-1.5 py-0.5 bg-well font-mono text-[11px] text-action rounded-[10px] border border-line"
          >
            {sub.slice(1, -1)}
          </code>
        );
      }
      return sub;
    });
  });

  return elements;
};

const renderMarkdown = (text) => {
  if (!text) return "";

  const parts = text.split(/(```[\s\S]*?```)/g);

  return parts.map((part, index) => {
    if (part.startsWith("```")) {
      const match = part.match(/```(\w*)\n([\s\S]*?)```/);
      const language = match ? match[1] : "";
      const codeContent = match ? match[2] : part.slice(3, -3);

      return (
        <CodeBlock
          key={`code-block-${index}`}
          language={language}
          code={codeContent}
        />
      );
    }

    const lines = part.split("\n");
    return (
      <div key={`paragraph-${index}`} className="space-y-2">
        {lines.map((line, lineIndex) => {
          const content = line;

          if (content.startsWith("### ")) {
            return (
              <h4
                key={lineIndex}
                className="text-[11px] font-bold text-subtle mt-4 mb-1 uppercase tracking-wider font-mono"
              >
                {content.slice(4)}
              </h4>
            );
          }
          if (content.startsWith("## ")) {
            return (
              <h3
                key={lineIndex}
                className="text-xs font-bold text-ink mt-4 mb-2 uppercase tracking-wide"
              >
                {content.slice(3)}
              </h3>
            );
          }

          if (content.startsWith("- ") || content.startsWith("* ")) {
            return (
              <ul
                key={lineIndex}
                className="list-disc pl-5 text-ink/90 text-xs my-1 space-y-1"
              >
                <li>{parseInlineElements(content.slice(2))}</li>
              </ul>
            );
          }

          if (/^\d+\.\s/.test(content)) {
            const match = content.match(/^(\d+)\.\s(.*)/);
            return (
              <ol
                key={lineIndex}
                className="list-decimal pl-5 text-ink/90 text-xs my-1 space-y-1"
                start={match[1]}
              >
                <li>{parseInlineElements(match[2])}</li>
              </ol>
            );
          }

          if (content.startsWith("> ")) {
            return (
              <blockquote
                key={lineIndex}
                className="border border-line bg-well px-3 py-2 my-2 text-xs text-subtle rounded-[10px]"
              >
                {parseInlineElements(content.slice(2))}
              </blockquote>
            );
          }

          if (content.trim() === "") {
            return <div key={lineIndex} className="h-1.5" />;
          }

          return (
            <p key={lineIndex} className="text-xs text-ink/90 leading-relaxed">
              {parseInlineElements(content)}
            </p>
          );
        })}
      </div>
    );
  });
};

const ISSUE_CONTEXT_STORAGE_KEY = "firstmate_active_issue_context";

function normalizeIssueContext(raw) {
  if (!raw || typeof raw !== "object") return null;
  const repo = typeof raw.repo === "string" ? raw.repo.trim() : "";
  const issueTitle = typeof raw.issueTitle === "string" ? raw.issueTitle.trim() : "";
  if (!repo && !issueTitle) return null;

  const num = Number(raw.issueNumber);
  return {
    repo,
    issueNumber: Number.isInteger(num) && num > 0 ? num : null,
    issueTitle,
    issueUrl: typeof raw.issueUrl === "string" ? raw.issueUrl.trim() : "",
    prUrl: typeof raw.prUrl === "string" ? raw.prUrl.trim() : "",
    prStatus: typeof raw.prStatus === "string" ? raw.prStatus.trim() : "",
    language: typeof raw.language === "string" ? raw.language.trim() : "",
    summary: typeof raw.summary === "string" ? raw.summary.trim() : "",
    setupSteps: Array.isArray(raw.setupSteps) ? raw.setupSteps.filter(Boolean).slice(0, 6) : [],
    filesToTouch: Array.isArray(raw.filesToTouch)
      ? raw.filesToTouch
          .map((f) => (typeof f === "string" ? f : f?.path))
          .filter(Boolean)
          .slice(0, 6)
      : [],
    gotchas: Array.isArray(raw.gotchas) ? raw.gotchas.filter(Boolean).slice(0, 4) : [],
    source: typeof raw.source === "string" ? raw.source : "",
  };
}

function parseIssueContextFromSearch(search) {
  if (!search) return null;
  const params = new URLSearchParams(search);
  const repo = params.get("repo") || "";
  const issueTitle = params.get("title") || "";
  if (!repo && !issueTitle) return null;
  return normalizeIssueContext({
    repo,
    issueNumber: params.get("issue"),
    issueTitle,
    issueUrl: params.get("url") || "",
    prUrl: params.get("prUrl") || "",
    prStatus: params.get("status") || "",
    language: params.get("lang") || "",
    source: "url",
  });
}

function loadStoredIssueContext(userId) {
  try {
    const raw = sessionStorage.getItem(ISSUE_CONTEXT_STORAGE_KEY + ":" + userId);
    return raw ? normalizeIssueContext(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

function saveStoredIssueContext(userId, ctx) {
  if (!userId) return;
  try {
    if (ctx) {
      sessionStorage.setItem(ISSUE_CONTEXT_STORAGE_KEY + ":" + userId, JSON.stringify(ctx));
    } else {
      sessionStorage.removeItem(ISSUE_CONTEXT_STORAGE_KEY + ":" + userId);
    }
  } catch {
    /* ignore storage write errors */
  }
}

function buildWelcomeMessage(ctx) {
  if (ctx && (ctx.repo || ctx.issueTitle)) {
    const target = ctx.repo
      ? `**${ctx.repo}${ctx.issueNumber ? ` #${ctx.issueNumber}` : ""}**`
      : "your active issue";
    return {
      role: "assistant",
      issueContext: ctx,
      content: `Hi! I am **FirstMate**, your AI Copilot — now locked onto ${target}.\n\nAsk me anything about setting up this repo locally, navigating the candidate files, resolving Git rebase/merge conflicts, or polishing your PR before submitting.`,
    };
  }
  return {
    role: "assistant",
    content:
      "Hi! I am **FirstMate**, your AI Copilot.\n\nAsk me to find beginner-friendly issues matching your tech stack, discover active open-source startups, or help with git workflows, CI failures, and PR reviews.",
  };
}

const AIPage = () => {
  const { user } = useAuth();
  return <ChatWorkspace key={user?.id || "signed-out"} />;
};

const ChatWorkspace = () => {
  const { user, loading: authLoading } = useAuth();
  const { isSupporter } = useSupporter();
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();

  const { remaining, limit, applyServerQuota, markExhausted } = useCopilotQuota(user?.id, {
    enabled: !isSupporter,
  });
  const outOfMessages = !isSupporter && remaining === 0;

  const [activeIssueContext, setActiveIssueContext] = useState(() => {
    const fromNav = normalizeIssueContext(location.state?.issueContext);
    if (fromNav) return fromNav;
    const fromUrl = parseIssueContextFromSearch(location.search);
    if (fromUrl) return fromUrl;
    return loadStoredIssueContext(user?.id);
  });

  const [chatHistory, setChatHistory] = useState([]);
  const [currentChatId, setCurrentChatId] = useState(null);
  const [messages, setMessages] = useState(() => [buildWelcomeMessage(activeIssueContext)]);
  const [input, setInput] = useState("");
  // A new conversation needs its own identity even before the insert returns.
  const active = useRef(null);
  const pending = useRef(new Map());
  const [draftAnswer, setDraftAnswer] = useState("");
  const scrollPanel = useRef(null);
  const [loadingStatus, setLoadingStatus] = useState("");
  const isLoading = Boolean(loadingStatus);
  const switchChat = (id) => {
    active.current = id;
    setCurrentChatId(id);
    const request = pending.current.get(id);
    setLoadingStatus(request?.status || "");
    setDraftAnswer(request?.draft || "");
  };
  const [renamingChatId, setRenamingChatId] = useState(null);
  const [renameInput, setRenameInput] = useState("");
  const [feedbackMap, setFeedbackMap] = useState({});
  const [activeCorrectionIdx, setActiveCorrectionIdx] = useState(null);
  const correctionTriggerRef = useRef(null);
  const [correctionText, setCorrectionText] = useState("");
  const [copiedMsgIdx, setCopiedMsgIdx] = useState(null);

  const messagesEndRef = useRef(null);

  // Sync incoming router state / URL query params when navigating from Kit or Status
  useEffect(() => {
    const fromNav = normalizeIssueContext(location.state?.issueContext);
    const fromUrl = !fromNav ? parseIssueContextFromSearch(location.search) : null;
    const incoming = fromNav || fromUrl;

    if (incoming) {
      setActiveIssueContext(incoming);
      switchChat(null);
      setMessages([buildWelcomeMessage(incoming)]);
      setFeedbackMap({});
      setActiveCorrectionIdx(null);

      if (fromNav) {
        // Clear router state so browser refresh does not wipe an active conversation
        navigate(location.pathname, { replace: true, state: {} });
      }
    }
  }, [location.state, location.search, location.pathname, navigate]);

  useEffect(() => {
    saveStoredIssueContext(user?.id, activeIssueContext);
  }, [user?.id, activeIssueContext]);

  useEffect(() => {
    const userId = user?.id;
    if (!userId) return;
    let cancelled = false;
    fetchChatHistory(userId).then(data => {
      if (!cancelled) setChatHistory(prev => {
        const seen = new Set(prev.map(chat => chat.id));
        return [...prev, ...data.filter(chat => !seen.has(chat.id))];
      });
    });
    return () => { cancelled = true; };
  }, [user?.id]);

  const loadChat = (id) => {
    const chat = chatHistory.find((c) => c.id === id);
    if (chat) {
      switchChat(id);
      setMessages(chat.messages);
      const savedCtx = normalizeIssueContext(chat.messages?.[0]?.issueContext);
      setActiveIssueContext(savedCtx);
      setFeedbackMap({});
      setActiveCorrectionIdx(null);
    }
  };

  const handleDeleteChat = async (id, e) => {
    e.stopPropagation();
    pending.current.delete(id);
    setChatHistory((prev) => prev.filter((c) => c.id !== id));
    if (currentChatId === id) {
      handleNewChat();
    }
    await deleteChatDB(id);
  };

  const handleRenameStart = (id, currentTitle, e) => {
    e.stopPropagation();
    setRenamingChatId(id);
    setRenameInput(currentTitle || "New Chat");
  };

  const handleRenameSubmit = async (id, e) => {
    e.stopPropagation();
    if (!renameInput.trim()) {
      setRenamingChatId(null);
      return;
    }
    const newTitle = renameInput.trim();
    setChatHistory((prev) =>
      prev.map((c) => (c.id === id ? { ...c, title: newTitle } : c)),
    );
    setRenamingChatId(null);
    await renameChatDB(id, newTitle);
  };

  const defaultSuggestions = [
    {
      text: "Find me beginner-friendly good first issues to contribute to",
      badge: "Find Issues",
      cta: "Find Open Issues",
      featured: true,
    },
    {
      text: "I use TypeScript, React, and Python — suggest a few new open-source startups I can contribute to",
      badge: "Startup Orgs",
      cta: "Search Startup Orgs",
      featured: true,
    },
    {
      text: "How do I prepare a proposal for Google Summer of Code (GSoC)?",
    },
    {
      text: "How do I fix a merge conflict using git rebase upstream/main?",
    },
    {
      text: "What is the difference between MIT, Apache 2.0, and GPLv3 licenses?",
    },
    {
      text: "How do I debug failed GitHub Actions CI checks on my PR?",
    },
  ];

  const contextSuggestions = activeIssueContext
    ? [
        {
          text: `Walk me through setting up ${activeIssueContext.repo || "this repository"} locally and creating a clean branch`,
        },
        {
          text: `How should I approach ${activeIssueContext.issueNumber ? `issue #${activeIssueContext.issueNumber}` : "this issue"} and verify my changes with tests?`,
        },
        {
          text: `I hit a git rebase or merge conflict on my branch for ${activeIssueContext.repo || "this repo"} — how do I fix it safely?`,
        },
        {
          text: `Help me write a clean commit message and PR description for ${activeIssueContext.repo || "this issue"}`,
        },
        {
          text: activeIssueContext.prUrl
            ? "My GitHub Actions CI checks failed on this PR — how do I reproduce and fix them locally?"
            : "What git workflow should I follow to keep my fork synced with upstream before opening a PR?",
        },
        {
          text: "Suggest a few new open-source startups matching my stack that I can contribute to next",
          badge: "Startup Orgs",
          featured: true,
        },
      ]
    : defaultSuggestions;

  const suggestions = contextSuggestions;

  const handleClearIssueContext = () => {
    setActiveIssueContext(null);
    saveStoredIssueContext(user?.id, null);
    if (messages.length <= 1) {
      setMessages([buildWelcomeMessage(null)]);
    }
  };

  const handleVote = async (msgIdx, voteType) => {
    const msg = messages[msgIdx];
    if (!msg || msg.role !== "assistant") return;

    const current = feedbackMap[msgIdx];
    const newVote = current === voteType ? null : voteType;
    setFeedbackMap((prev) => ({ ...prev, [msgIdx]: newVote }));

    if (newVote) {
      setMessageFeedback(`msg-${currentChatId || "temp"}-${msgIdx}`, newVote);
      await recordAiFeedback({
        userQuery:
          msg.userQuery || messages[msgIdx - 1]?.content || "Open source question",
        assistantResponse: msg.content,
        feedbackType: newVote,
        userId: user?.id,
      });
      if (newVote === "up") {
        toast.success("Thank you for the feedback!", { id: "fb-toast" });
      } else {
        toast("Thanks for the feedback. Click 'Teach FirstMate' to train a better answer.", {
          id: "fb-toast",
        });
      }
    }
  };

  const handleCopyMessage = (content, msgIdx) => {
    navigator.clipboard.writeText(content);
    setCopiedMsgIdx(msgIdx);
    toast.success("Solution copied to clipboard!", { id: "copy-toast" });
    setTimeout(() => setCopiedMsgIdx(null), 2000);
  };

  const handleCorrectionSubmit = async (msgIdx) => {
    const msg = messages[msgIdx];
    if (!correctionText.trim() || !msg) return;

    await recordAiFeedback({
      userQuery:
        msg.userQuery || messages[msgIdx - 1]?.content || "Open source question",
      assistantResponse: msg.content,
      feedbackType: "correction",
      correctionText: correctionText.trim(),
      userId: user?.id,
    });

    toast.success("Saved! FirstMate will reference your note on future queries.", {
      id: "learn-toast",
    });
    setActiveCorrectionIdx(null);
    setCorrectionText("");
    setFeedbackMap((prev) => ({ ...prev, [msgIdx]: "up" }));

    if (user?.id) {
      queryClient.invalidateQueries({ queryKey: taughtFirstMateKeys.user(user.id) });
      queryClient.invalidateQueries({ queryKey: badgeSummaryKey(user.id) });
    }
  };

  useEffect(() => {
    if (!authLoading && !user) {
      navigate("/login");
    }
  }, [user, authLoading, navigate]);

  useEffect(() => {
    document.title =
      "FirstMate AI Copilot | FirstIssue.dev - Your Open Source Assistant";
    const metaDesc = document.querySelector('meta[name="description"]');
    if (metaDesc) {
      metaDesc.setAttribute(
        "content",
        "Meet FirstMate AI, your dedicated assistant for open-source contributions. Get answers about Git commands, codebase architecture, and verification workflows in real-time.",
      );
    }
  }, []);

  useEffect(() => {
    if (messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, isLoading]);

  useEffect(() => {
    const panel = scrollPanel.current;
    if (draftAnswer && panel && panel.scrollHeight - panel.scrollTop - panel.clientHeight < 160) {
      panel.scrollTop = panel.scrollHeight;
    }
  }, [draftAnswer]);

  const handleSuggestionClick = (text) => {
    if (isLoading || outOfMessages) return;
    sendMessage(text);
  };

  const handleNewChat = () => {
    switchChat(null);
    setActiveIssueContext(null);
    saveStoredIssueContext(user?.id, null);
    setMessages([buildWelcomeMessage(null)]);
    setFeedbackMap({});
    setActiveCorrectionIdx(null);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!input.trim() || isLoading || outOfMessages) return;
    sendMessage(input.trim());
    setInput("");
  };

  const sendMessage = async (text) => {
    if (pending.current.has(active.current)) return;
    let key = currentChatId || Symbol("draft");
    active.current = key;
    let status;
    if (/\b(good first issue|beginner|find.*issue|community issue|trending issue|open[- ]source issue|issues? in|issues? for)\b/i.test(text)) {
      status = "Finding matching open-source issues...";
    } else if (/\b(startup|startups|startup org)\b/i.test(text)) {
      status = "Finding matching open-source startups...";
    } else {
      status = "Thinking...";
    }

    const request = { status, draft: "" };
    pending.current.set(key, request);
    setDraftAnswer("");
    setLoadingStatus(status);
    const userMessage = { role: "user", content: text };
    const baseMessages =
      activeIssueContext && messages.length > 0 && !messages[0]?.issueContext
        ? [{ ...messages[0], issueContext: activeIssueContext }, ...messages.slice(1)]
        : messages;
    const newMessages = [...baseMessages, userMessage];
    setMessages(newMessages);

    let chatId = currentChatId;
    const contextPrefix = activeIssueContext?.repo
      ? `[${activeIssueContext.repo}${activeIssueContext.issueNumber ? `#${activeIssueContext.issueNumber}` : ""}] `
      : "";
    const rawTitle = `${contextPrefix}${text}`;
    const title = rawTitle.slice(0, 56) + (rawTitle.length > 56 ? "..." : "");

    if (!chatId) {
      const created = await createChatDB(user.id, title, newMessages).catch(() => null);
      if (created) {
        chatId = created.id;
        pending.current.delete(key);
        pending.current.set(chatId, request);
        if (active.current === key) switchChat(chatId);
        key = chatId;
        setChatHistory((prev) => [created, ...prev]);
      }
    } else {
      setChatHistory((prev) =>
        prev.map((c) =>
          c.id === chatId
            ? { ...c, messages: newMessages, updated_at: new Date().toISOString() }
            : c,
        ),
      );
      await updateChatMessages(chatId, newMessages).catch(() => toast.error("Could not save your message."));
    }

    const finish = async (reply) => {
      if (!pending.current.has(key)) return; // Deleted while waiting.
      const finalMessages = [...newMessages, reply];
      request.draft = "";
      request.status = "Saving conversation…";
      if (active.current === key) {
        setLoadingStatus(request.status);
        setDraftAnswer("");
        setMessages(finalMessages);
      }
      if (!chatId) return;
      setChatHistory(prev => prev.map(chat => chat.id === chatId
        ? { ...chat, messages: finalMessages, updated_at: new Date().toISOString() }
        : chat));
      await updateChatMessages(chatId, finalMessages).catch(() => toast.error("Could not save this answer."));
    };

    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (session?.user?.id !== user.id) return;
      const headers = {
        "Content-Type": "application/json",
      };
      if (session?.access_token) {
        headers["Authorization"] = `Bearer ${session.access_token}`;
      }

      const learned = findMatchingLearnedContext(text);

      const response = await fetch(
        `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/kb-query`,
        {
          method: "POST",
          headers,
          signal: AbortSignal.timeout(65000),
          body: JSON.stringify({
            stream: true,
            message: text,
            previousIssues: messages.slice(-12).flatMap(m => m.matchedIssues?.map(i => i.issue_url) || []),
            history: messages
              .slice(1).slice(-8)
              .map((m) => ({ role: m.role, content: m.content })),
            learnedContext: learned,
            issueContext: activeIssueContext || null,
          }),
        },
      );

      if (!response.ok) {
        const errorJson = await response.json().catch(() => ({}));

        if (response.status === 429 && errorJson.code === "daily_limit_reached") {
          markExhausted(errorJson.limit);
          const limitMessage = {
            role: "assistant",
            content: `**You've used all ${errorJson.limit || limit} free FirstMate messages for today.**\n\nYour allowance resets at midnight UTC. Supporters get **unlimited** FirstMate chat — along with AI Smart Match and unlimited Proof of Work — for $9/mo.`,
          };
          await finish(limitMessage);
          return;
        }

        throw new Error(errorJson.error || `Server responded with ${response.status}`);
      }

      const data = await readFirstMateResponse(response, draft => {
        if (pending.current.get(key) !== request) return;
        request.draft = draft;
        if (active.current === key) setDraftAnswer(draft);
      });
      if (typeof data.answer !== "string" || !data.answer.trim()) throw new Error("Empty answer. Please try again.");
      applyServerQuota(data.quota);

      const assistantMessage = {
        id: `msg-${Date.now()}`,
        role: "assistant",
        content: data.answer,
        unavailableSources: data.unavailable_sources || [],
        sources: data.sources || [],
        startupOrgs: Array.isArray(data.startup_orgs) ? data.startup_orgs : [],
        matchedIssues: Array.isArray(data.matched_issues) ? data.matched_issues : [],
        needsTechStack: Boolean(data.needs_tech_stack),
        userQuery: text,
        learnedApplied: !data.out_of_scope && Boolean(data.learned_applied),
      };

      await finish(assistantMessage);
    } catch (error) {
      const errorMessage = {
        role: "assistant",
        content: `**Error querying AI Copilot:** ${error.message || "Failed to reach server. Please check your connection."}`,
      };
      await finish(errorMessage);
    } finally {
      pending.current.delete(key);
      if (active.current === key) setLoadingStatus("");
    }
  };

  if (authLoading || !user) {
    return (
      <div className="flex bg-paper min-h-screen items-center justify-center text-ink">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="w-7 h-7 text-action animate-spin" />
          <p className="text-xs font-mono text-subtle">Loading FirstMate...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex bg-paper min-h-screen text-ink font-sans">
      {/* Sidebar Navigation */}
      <AppSidebar>
        {chatHistory.length > 0 && (
          <div className="mt-2 mb-4">
            <h3 className="text-[11px] font-mono font-bold text-muted uppercase tracking-wider mb-2 px-1">
              Recent Chats
            </h3>
            <div className="space-y-1 max-h-[35vh] overflow-y-auto pr-1">
              {chatHistory.map((chat) => (
                <div key={chat.id} className="relative group flex items-center">
                  {renamingChatId === chat.id ? (
                    <div className="flex items-center w-full px-2 py-1.5 bg-surface rounded-[10px] border border-action mx-1">
                      <input
                        type="text"
                        aria-label="Rename conversation title"
                        value={renameInput}
                        onChange={(e) => setRenameInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") handleRenameSubmit(chat.id, e);
                          if (e.key === "Escape") setRenamingChatId(null);
                        }}
                        className="flex-1 bg-transparent text-xs text-ink focus:outline-none min-w-0"
                        autoFocus
                      />
                      <button
                        type="button"
                        aria-label="Save chat title"
                        onClick={(e) => handleRenameSubmit(chat.id, e)}
                        className="ml-1 text-positive hover:text-action p-1 cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => loadChat(chat.id)}
                        className={`w-full text-left px-2.5 py-1.5 text-xs rounded-[10px] border truncate transition-colors pr-14 cursor-pointer ${
                          currentChatId === chat.id
                            ? "bg-tint text-ink border-line font-medium"
                            : "text-subtle border-transparent hover:bg-surface hover:text-ink"
                        }`}
                      >
                        {chat.title || "New Chat"}
                      </button>
                      <div className="absolute right-1 top-1/2 -translate-y-1/2 flex items-center opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity bg-surface border border-line px-0.5 rounded-[10px]">
                        <button
                          type="button"
                          aria-label={`Rename chat ${chat.title || "New Chat"}`}
                          onClick={(e) => handleRenameStart(chat.id, chat.title, e)}
                          className="p-1 text-muted hover:text-ink transition-colors rounded-[10px] cursor-pointer"
                          title="Rename Chat"
                        >
                          <Pencil className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Delete chat ${chat.title || "New Chat"}`}
                          onClick={(e) => handleDeleteChat(chat.id, e)}
                          className="p-1 text-muted hover:text-danger transition-colors rounded-[10px] cursor-pointer"
                          title="Delete Chat"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </AppSidebar>

      {/* Main Container */}
      <main className="flex-1 flex flex-col min-h-screen bg-paper relative pb-20 lg:pb-0">
        {/* Sticky Header */}
        <header className="h-14 sm:h-16 border-b border-hairline bg-paper/95 backdrop-blur-sm sticky top-0 z-30 flex items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <Link
              to="/"
              className="lg:hidden shrink-0"
              aria-label="FirstIssue.dev home"
            >
              <BrandMark size="sm" />
            </Link>
            <span className="text-base sm:text-lg font-bold text-ink tracking-tight">
              FirstMate AI
            </span>
            <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-[10px] border border-line bg-surface">
              <span className="w-1.5 h-1.5 rounded-full bg-positive" aria-hidden="true" />
              <span className="text-[11px] text-subtle font-mono uppercase tracking-wider font-semibold">
                Online
              </span>
            </div>

            {!isSupporter && (
              <Link
                to="/support"
                title="Supporters get unlimited FirstMate messages"
                className={`hidden sm:flex items-center gap-1 px-2 py-0.5 rounded-[10px] border transition-colors tabular-nums ${
                  outOfMessages
                    ? "border-warning/40 bg-warning/10 text-warning hover:border-warning/60"
                    : "border-line bg-surface text-subtle hover:border-edge hover:text-ink"
                }`}
              >
                <span className="text-[11px] font-mono uppercase tracking-wider font-semibold">
                  {remaining == null ? "Daily usage unavailable" : `${remaining} / ${limit} left today`}
                </span>
              </Link>
            )}
          </div>

          <button
            type="button"
            onClick={handleNewChat}
            disabled={isLoading || messages.length <= 1}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-surface border border-line text-ink hover:border-edge hover:bg-tint transition-colors rounded-[10px] text-xs font-semibold disabled:opacity-40 disabled:pointer-events-none cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 text-action" />
            <span>New Chat</span>
          </button>
        </header>

        {/* Active Issue / PR Context Banner */}
        {activeIssueContext && (
          <div className="border-b border-hairline bg-surface px-4 sm:px-6 py-2.5">
            <div className="max-w-3xl mx-auto flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="p-1.5 rounded-[10px] bg-well border border-action/40 text-action shrink-0">
                  {activeIssueContext.prUrl || activeIssueContext.source === "status" ? (
                    <GitPullRequest className="w-3.5 h-3.5" />
                  ) : (
                    <Wrench className="w-3.5 h-3.5" />
                  )}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[11px] font-mono font-semibold text-action truncate">
                      {activeIssueContext.repo || "Active Issue"}
                      {activeIssueContext.issueNumber ? ` #${activeIssueContext.issueNumber}` : ""}
                    </span>
                    {activeIssueContext.language && (
                      <span className="px-1.5 py-0.5 rounded-[10px] bg-well border border-line text-[10px] font-mono text-subtle">
                        {activeIssueContext.language}
                      </span>
                    )}
                    {activeIssueContext.prStatus && (
                      <span className="px-1.5 py-0.5 rounded-[10px] bg-positive/10 border border-positive/30 text-[10px] font-mono uppercase text-positive">
                        {activeIssueContext.prStatus.replace("_", " ")}
                      </span>
                    )}
                    {(activeIssueContext.setupSteps?.length > 0 || activeIssueContext.filesToTouch?.length > 0) && (
                      <span className="hidden sm:inline-flex px-1.5 py-0.5 rounded-[10px] bg-well border border-hairline text-[10px] font-mono text-muted">
                        Kit context attached
                      </span>
                    )}
                  </div>
                  {activeIssueContext.issueTitle && (
                    <p className="text-xs text-ink truncate mt-0.5">
                      {activeIssueContext.issueTitle}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {(activeIssueContext.prUrl || activeIssueContext.issueUrl) && (
                  <a
                    href={activeIssueContext.prUrl || activeIssueContext.issueUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    title="Open on GitHub"
                    aria-label="Open attached issue or PR on GitHub"
                    className="p-1.5 rounded-[10px] bg-well border border-line text-subtle hover:text-action hover:border-edge transition-colors"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
                <button
                  type="button"
                  onClick={handleClearIssueContext}
                  title="Detach issue context"
                  aria-label="Detach issue context"
                  className="p-1.5 rounded-[10px] bg-well border border-line text-muted hover:text-ink hover:border-edge transition-colors cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Chat Message Panel */}
        <div ref={scrollPanel} className="flex-1 overflow-y-auto w-full pb-36 pt-6">
          <div className="max-w-3xl mx-auto px-4 sm:px-6 md:px-8 space-y-5">
            {/* Empty Chat Welcome State */}
            {messages.length === 1 && !isLoading && (
              <div className="py-6 sm:py-8 text-center space-y-5 flex flex-col items-center justify-center">
                  <Companion />

                <div className="space-y-1.5">
                    <h1 className="text-3xl sm:text-4xl font-bold text-ink">
                    {activeIssueContext?.repo
                      ? `Need a hand with ${activeIssueContext.repo}?`
                        : "Hi, I’m FirstMate."}
                  </h1>
                    <p className="text-base text-subtle max-w-md mx-auto leading-relaxed">
                    {activeIssueContext?.repo
                      ? "FirstMate has your issue details loaded. Ask about local setup, Git conflicts, test runs, or PR conventions."
                        : "What would you like to work on today?"}
                  </p>
                </div>

                {/* Suggestions Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 w-full max-w-2xl pt-2">
                  {suggestions.map((sug, idx) => {
                    const sugText = typeof sug === "string" ? sug : sug.text;
                    const isFeatured = typeof sug === "object" && sug.featured;
                    const badge = typeof sug === "object" ? sug.badge : null;
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => handleSuggestionClick(sugText)}
                        className={`text-left p-4 rounded-[10px] border transition-colors flex flex-col justify-between group cursor-pointer ${
                          isFeatured
                            ? "bg-surface border-action/40 hover:border-action hover:bg-tint"
                            : "bg-surface border-line hover:border-action/60 hover:bg-tint"
                        }`}
                      >
                        <div className="space-y-2 mb-3">
                          {badge && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[10px] bg-action/10 border border-action/30 text-[10px] font-mono uppercase tracking-wider text-action font-semibold">
                              <Rocket className="w-3 h-3" />
                              <span>{badge}</span>
                            </span>
                          )}
                          <span className="font-medium text-xs text-ink leading-relaxed block">
                            {sugText}
                          </span>
                        </div>
                        <span className="text-[11px] text-muted group-hover:text-action flex items-center gap-1 transition-colors font-semibold font-mono">
                          <span>
                            {typeof sug === "object" && sug.cta
                              ? sug.cta
                              : isFeatured
                              ? "Search Startup Orgs"
                              : "Ask FirstMate"}
                          </span>
                          <ChevronRight className="w-3 h-3 transition-transform group-hover:translate-x-0.5" />
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Render Active Message Threads */}
            {messages.map((msg, idx) => {
              const isAssistant = msg.role === "assistant";
              return (
                <div
                  key={idx}
                  className={`flex items-start gap-3.5 p-4 transition-colors ${
                    isAssistant
                      ? "bg-surface border border-line rounded-[10px]"
                      : "bg-well border border-hairline rounded-[10px]"
                  }`}
                >
                  {/* Avatar Icon */}
                  <div
                    className={`p-1.5 rounded-[10px] border shrink-0 ${
                      isAssistant
                        ? "bg-well text-action border-line"
                        : "bg-tint text-ink border-line"
                    }`}
                  >
                    {isAssistant ? <Bot className="w-4 h-4" /> : <User className="w-4 h-4" />}
                  </div>

                  {/* Message Column */}
                  <div className="flex-1 space-y-2 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-bold font-mono uppercase tracking-wider text-muted">
                        {isAssistant ? "FirstMate" : "You"}
                      </span>
                    </div>

                    <div className="text-xs text-ink leading-relaxed break-words">
                      {isAssistant ? renderMarkdown(msg.content) : msg.content}
                    </div>

                    {isAssistant && msg.unavailableSources?.length > 0 && (
                      <p className="text-xs text-subtle">
                        Partial results. Temporarily unavailable: {msg.unavailableSources.join(", ")}.
                      </p>
                    )}
                    {/* Stack choices narrow the initial results. */}
                    {isAssistant && msg.needsTechStack && idx === messages.length - 1 && !isLoading && (
                      <div className="pt-2.5 border-t border-hairline space-y-2">
                        <span className="text-[11px] text-muted font-mono uppercase tracking-wider font-semibold block">
                          Pick your stack or area:
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {[
                            { label: "JavaScript / React", prompt: "JavaScript and React" },
                            { label: "TypeScript", prompt: "TypeScript" },
                            { label: "Python", prompt: "Python" },
                            { label: "Go", prompt: "Go" },
                            { label: "Rust", prompt: "Rust" },
                            { label: "Java", prompt: "Java" },
                            { label: "Documentation", prompt: "Documentation and docs" },
                            { label: "Any language", prompt: "Any language" },
                          ].map((chip) => (
                            <button
                              key={chip.label}
                              type="button"
                              disabled={isLoading || outOfMessages}
                              onClick={() => handleSuggestionClick(chip.prompt)}
                              className="px-2.5 py-1 rounded-[10px] bg-well border border-line hover:border-action text-[11px] font-mono text-ink hover:text-action transition-colors cursor-pointer disabled:opacity-40"
                            >
                              {chip.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Matched Open-Source Issues Cards */}
                    {isAssistant && Array.isArray(msg.matchedIssues) && msg.matchedIssues.length > 0 && (
                      <div className="pt-3 border-t border-hairline space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] text-action font-bold uppercase tracking-wider font-mono inline-flex items-center gap-1.5">
                            <Compass className="w-3.5 h-3.5" />
                            <span>Matched Open Issues ({msg.matchedIssues.length})</span>
                          </span>
                          <Link
                            to="/explore"
                            className="text-[11px] font-mono text-muted hover:text-action transition-colors inline-flex items-center gap-1"
                          >
                            <span>Browse all in Explore</span>
                            <ChevronRight className="w-3 h-3" />
                          </Link>
                        </div>

                        <div className="grid grid-cols-1 gap-2.5">
                          {msg.matchedIssues.map((issue) => {
                            const detailPath = issue.issue_number
                              ? issuePath({ repo: issue.repo_full_name, number: issue.issue_number, from: "firstmate" })
                              : "/explore";
                            const sourceMeta = {
                              community: {
                                label: "Community",
                                cls: "bg-action/10 border-action/35 text-action",
                              },
                              startup: {
                                label: "Startup Org",
                                cls: "bg-info/10 border-info/35 text-info",
                              },
                              trusted: {
                                label: "Trusted Repo",
                                cls: "bg-positive/10 border-positive/35 text-positive",
                              },
                              trending: {
                                label: "Trending",
                                cls: "bg-warning/10 border-warning/35 text-warning",
                              },
                              github: {
                                label: "All Issues",
                                cls: "bg-surface border-line text-subtle",
                              },
                            }[issue.source_type] || {
                              label: "All Issues",
                              cls: "bg-surface border-line text-subtle",
                            };

                            const exploreHref = `/explore?repo=${encodeURIComponent(issue.repo_full_name)}${
                              issue.issue_number ? `&issue=${issue.issue_number}` : ""
                            }`;

                            return (
                              <div
                                key={issue.id || issue.issue_url}
                                className="p-3 rounded-[10px] bg-well border border-line hover:border-action/50 transition-colors space-y-2"
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <div className="min-w-0 space-y-1">
                                    <div className="flex items-center gap-1.5 flex-wrap text-[10px] font-mono text-muted">
                                      <span
                                        className={`px-1.5 py-0.5 rounded-[10px] border uppercase tracking-wider font-semibold ${sourceMeta.cls}`}
                                      >
                                        {sourceMeta.label}
                                      </span>
                                      <span className="text-subtle font-semibold truncate">
                                        {issue.repo_full_name}
                                        {issue.issue_number ? ` #${issue.issue_number}` : ""}
                                      </span>
                                      {issue.language && (
                                        <span className="px-1.5 py-0.5 rounded-[10px] bg-surface border border-hairline text-subtle">
                                          {issue.language}
                                        </span>
                                      )}
                                    </div>
                                    <Link
                                      to={detailPath}
                                      className="text-xs font-semibold text-ink hover:text-action transition-colors leading-snug block"
                                    >
                                      {issue.title}
                                    </Link>
                                  </div>
                                </div>

                                {Array.isArray(issue.labels) && issue.labels.length > 0 && (
                                  <div className="flex flex-wrap gap-1">
                                    {issue.labels.slice(0, 4).map((lbl) => (
                                      <span
                                        key={lbl}
                                        className="px-1.5 py-0.5 rounded-[10px] bg-surface border border-hairline text-[10px] font-mono text-subtle"
                                      >
                                        {lbl}
                                      </span>
                                    ))}
                                  </div>
                                )}

                                <div className="flex items-center justify-between gap-2 pt-2 border-t border-hairline text-[10px] font-mono text-muted">
                                  <div className="flex items-center gap-3 tabular-nums">
                                    {issue.repo_stars > 0 && (
                                      <span className="inline-flex items-center gap-1 text-subtle">
                                        <Star className="w-3 h-3 text-action" />
                                        {issue.repo_stars >= 1000
                                          ? `${(issue.repo_stars / 1000).toFixed(1)}k`
                                          : issue.repo_stars.toLocaleString()}
                                      </span>
                                    )}
                                    <span
                                      className={`inline-flex items-center gap-1 ${
                                        issue.comments_count === 0 ? "text-positive" : "text-subtle"
                                      }`}
                                    >
                                      <MessageSquare className="w-3 h-3" />
                                      {issue.comments_count === 0
                                        ? "Unclaimed (0 comments)"
                                        : `${issue.comments_count} comment${issue.comments_count === 1 ? "" : "s"}`}
                                    </span>
                                  </div>

                                  <div className="flex items-center gap-2.5 shrink-0">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const ctx = normalizeIssueContext({
                                          repo: issue.repo_full_name,
                                          issueNumber: issue.issue_number,
                                          issueTitle: issue.title,
                                          issueUrl: issue.issue_url,
                                          language: issue.language || "",
                                          source: "firstmate",
                                        });
                                        if (ctx) {
                                          setActiveIssueContext(ctx);
                                          setInput(
                                            `How should I set up ${issue.repo_full_name} locally and start working on #${issue.issue_number || "this issue"}?`,
                                          );
                                        }
                                      }}
                                      className="text-subtle hover:text-ink transition-colors cursor-pointer"
                                    >
                                      Work on this
                                    </button>
                                    <Link
                                      to={exploreHref}
                                      className="text-subtle hover:text-action transition-colors"
                                    >
                                      Explore
                                    </Link>
                                    <Link
                                      to={detailPath}
                                      className="inline-flex items-center gap-1 text-action hover:underline font-semibold"
                                    >
                                      <span>Open issue</span>
                                      <ChevronRight className="w-2.5 h-2.5" />
                                    </Link>
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Matched Startup Orgs Cards */}
                    {isAssistant && Array.isArray(msg.startupOrgs) && msg.startupOrgs.length > 0 && (
                      <div className="pt-3 border-t border-hairline space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] text-action font-bold uppercase tracking-wider font-mono inline-flex items-center gap-1.5">
                            <Rocket className="w-3.5 h-3.5" />
                            <span>Matched Startup Orgs ({msg.startupOrgs.length})</span>
                          </span>
                          <Link
                            to="/explore"
                            className="text-[11px] font-mono text-muted hover:text-action transition-colors inline-flex items-center gap-1"
                          >
                            <span>Browse all in Explore</span>
                            <ChevronRight className="w-3 h-3" />
                          </Link>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          {msg.startupOrgs.map((org) => (
                            <div
                              key={org.id || org.github_name}
                              className="p-3 rounded-[10px] bg-well border border-line hover:border-action/50 transition-colors flex flex-col justify-between gap-2"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="flex items-center gap-2 min-w-0">
                                  <img loading="lazy" decoding="async"
                                    src={`https://github.com/${org.github_name}.png?size=40`}
                                    alt={org.display_name || org.github_name}
                                    className="w-7 h-7 rounded-[10px] border border-hairline bg-surface object-cover shrink-0"
                                    onError={(e) => {
                                      e.currentTarget.style.display = "none";
                                    }}
                                  />
                                  <div className="min-w-0">
                                    <a
                                      href={org.github_url || `https://github.com/${org.github_name}`}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="text-xs font-semibold text-ink hover:text-action transition-colors truncate block"
                                    >
                                      {org.display_name || org.github_name}
                                    </a>
                                    <span className="text-[10px] font-mono text-muted truncate block">
                                      @{org.github_name}
                                    </span>
                                  </div>
                                </div>
                                {org.category && (
                                  <span className="text-[10px] font-mono uppercase tracking-wider px-1.5 py-0.5 rounded-[10px] bg-surface border border-line text-action shrink-0">
                                    {org.category}
                                  </span>
                                )}
                              </div>

                              <p className="text-[11px] text-subtle leading-relaxed line-clamp-2">
                                {org.description}
                              </p>

                              <div className="flex items-center justify-between pt-2 border-t border-hairline text-[10px] font-mono text-muted">
                                <div className="flex items-center gap-2.5 tabular-nums">
                                  {org.stars != null && (
                                    <span className="inline-flex items-center gap-1 text-subtle">
                                      <Star className="w-3 h-3 text-action" />
                                      {org.stars >= 1000
                                        ? `${(org.stars / 1000).toFixed(1)}k`
                                        : org.stars.toLocaleString()}
                                    </span>
                                  )}
                                  {org.founded_year && <span>Est. {org.founded_year}</span>}
                                  {org.country && (
                                    <span className="inline-flex items-center gap-0.5">
                                      <Globe className="w-2.5 h-2.5" />
                                      {org.country}
                                    </span>
                                  )}
                                </div>
                                <div className="flex items-center gap-2 shrink-0">
                                  {org.website && (
                                    <a
                                      href={org.website}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="text-muted hover:text-ink transition-colors"
                                      title="Visit website"
                                    >
                                      Site
                                    </a>
                                  )}
                                  <a
                                    href={org.github_url || `https://github.com/${org.github_name}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 text-action hover:underline font-semibold"
                                  >
                                    <span>GitHub</span>
                                    <ExternalLink className="w-2.5 h-2.5" />
                                  </a>
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Sources Section */}
                    {isAssistant && msg.sources && msg.sources.length > 0 && (
                      <div className="pt-3 border-t border-hairline space-y-1.5">
                        <span className="text-[11px] text-muted font-bold uppercase tracking-wider block font-mono">
                          Related Guides:
                        </span>
                        <div className="flex flex-wrap gap-2">
                          {msg.sources.map((src, srcIdx) => {
                            const isUrl =
                              src.path &&
                              (src.path.startsWith("http://") ||
                                src.path.startsWith("https://"));
                            return isUrl ? (
                              <a
                                key={srcIdx}
                                href={src.path}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[10px] bg-well text-[11px] text-subtle border border-line hover:border-action hover:text-ink transition-colors font-mono"
                              >
                                <span>{src.title || src.source}</span>
                                <ExternalLink className="w-3 h-3 opacity-70" />
                              </a>
                            ) : (
                              <div
                                key={srcIdx}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[10px] bg-well text-[11px] text-subtle border border-hairline font-mono"
                              >
                                <span>{src.title || src.source}</span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Self-Learning & Action Bar */}
                    {isAssistant && idx > 0 && (
                      <div className="pt-2.5 mt-2 border-t border-hairline flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleVote(idx, "up")}
                            aria-label="Mark answer helpful"
                            aria-pressed={feedbackMap[idx] === "up"}
                            title="Helpful answer (trains FirstMate)"
                            className={`flex items-center gap-1 px-2 py-1 rounded-[10px] text-[11px] transition-colors cursor-pointer ${
                              feedbackMap[idx] === "up"
                                ? "bg-positive/15 text-positive border border-positive/40 font-semibold"
                                : "text-muted hover:text-ink hover:bg-tint border border-transparent"
                            }`}
                          >
                            <ThumbsUp className="w-3 h-3" />
                            <span>Helpful</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleVote(idx, "down")}
                            aria-label="Mark answer unhelpful"
                            aria-pressed={feedbackMap[idx] === "down"}
                            title="Needs improvement"
                            className={`flex items-center gap-1 px-2 py-1 rounded-[10px] text-[11px] transition-colors cursor-pointer ${
                              feedbackMap[idx] === "down"
                                ? "bg-danger/15 text-danger border border-danger/40 font-semibold"
                                : "text-muted hover:text-ink hover:bg-tint border border-transparent"
                            }`}
                          >
                            <ThumbsDown className="w-3 h-3" />
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setActiveCorrectionIdx(activeCorrectionIdx === idx ? null : idx);
                              setCorrectionText("");
                            }}
                            ref={activeCorrectionIdx === idx ? correctionTriggerRef : null}
                            aria-expanded={activeCorrectionIdx === idx}
                            title="Teach FirstMate a better solution or note"
                            className="flex items-center gap-1 px-2 py-1 rounded-[10px] text-[11px] text-warning hover:bg-warning/10 transition-colors border border-warning/30 hover:border-warning/50 cursor-pointer"
                          >
                            <Lightbulb className="w-3 h-3" />
                            <span>Teach FirstMate</span>
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleCopyMessage(msg.content, idx)}
                          aria-label="Copy assistant response"
                          className={`flex items-center gap-1 px-2 py-1 rounded-[10px] text-[11px] transition-colors cursor-pointer ${
                            copiedMsgIdx === idx
                              ? "text-positive"
                              : "text-muted hover:text-ink hover:bg-tint"
                          }`}
                        >
                          {copiedMsgIdx === idx ? (
                            <>
                              <Check className="w-3 h-3 text-positive" />
                              <span className="font-semibold">Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" />
                              <span>Copy</span>
                            </>
                          )}
                        </button>
                      </div>
                    )}

                    {/* Inline "Teach FirstMate" Correction Form */}
                    {activeCorrectionIdx === idx && (
                      <div className="mt-2.5 p-3 rounded-[10px] bg-well border border-warning/40 space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-semibold text-warning font-mono flex items-center gap-1.5">
                            <Lightbulb className="w-3.5 h-3.5" />
                            <span>Teach FirstMate a Better Solution</span>
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              correctionTriggerRef.current?.focus();
                              setActiveCorrectionIdx(null);
                            }}
                            className="text-[11px] text-muted hover:text-ink cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                        <p className="text-[11px] text-subtle">
                          Provide a corrected terminal command, parameter tip, or clarification for future queries.
                        </p>
                        <textarea
                          rows={2}
                          autoFocus
                          aria-label="Correction or improved solution note"
                          value={correctionText}
                          onChange={(e) => setCorrectionText(e.target.value)}
                          placeholder="e.g. For git rebase conflicts, run: git rebase --continue after staging files..."
                          className="w-full bg-surface text-xs text-ink p-2.5 rounded-[10px] border border-line focus:outline-none focus:border-action font-mono resize-none placeholder:text-muted"
                        />
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => handleCorrectionSubmit(idx)}
                            disabled={!correctionText.trim()}
                            className="px-3 py-1.5 bg-action hover:bg-action-hover text-on-action text-[11px] font-semibold rounded-[10px] disabled:opacity-40 transition-colors flex items-center gap-1 cursor-pointer"
                          >
                            <Sparkles className="w-3 h-3" />
                            <span>Save Note</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}

            {/* Chatbot Generation Indicator */}
            {isLoading && draftAnswer && (
              <div aria-busy="true" className="flex items-start gap-3.5 rounded-[10px] border border-line bg-surface p-4">
                <Bot aria-hidden="true" className="mt-1 h-4 w-4 shrink-0 text-action" />
                <div className="min-w-0 whitespace-pre-wrap break-words text-sm leading-relaxed text-ink">{draftAnswer}</div>
              </div>
            )}
            {isLoading && !draftAnswer && (
              <div className="flex items-center gap-3.5 p-4 rounded-[10px] bg-surface border border-line">
                <div className="p-1.5 rounded-[10px] border shrink-0 bg-well text-action border-line">
                  <Bot className="w-4 h-4" />
                </div>
                <div className="flex items-center gap-2.5">
                  <Loader2 className="w-3.5 h-3.5 text-action animate-spin" />
                  <span className="text-xs font-mono text-subtle">
                    {loadingStatus}
                  </span>
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>
        </div>

        {/* Floating Composer */}
        <div className="sticky bottom-14 lg:bottom-0 left-0 right-0 p-4 md:p-6 bg-gradient-to-t from-paper via-paper/95 to-transparent z-20">
          <div className="max-w-3xl mx-auto">
            {outOfMessages ? (
              <div className="flex flex-col sm:flex-row sm:items-center gap-3 bg-surface border border-warning/40 rounded-[10px] p-4 shadow-2xl">
                <div className="flex items-start gap-3 flex-1 min-w-0">
                  <div className="p-1.5 rounded-[10px] border border-warning/40 bg-warning/10 text-warning shrink-0">
                    <Lock className="w-4 h-4" />
                  </div>
                  <div className="space-y-0.5 min-w-0">
                    <p className="text-xs font-bold text-ink">
                      Daily free limit reached
                    </p>
                    <p className="text-[11px] text-subtle leading-relaxed">
                      You&apos;ve used all {limit} FirstMate messages for today. Resets at midnight UTC — or go unlimited now.
                    </p>
                  </div>
                </div>
                <Link
                  to="/support"
                  className="flex items-center justify-center gap-1.5 px-4 py-2 bg-action hover:bg-action-hover text-on-action rounded-[10px] text-xs font-semibold transition-colors shrink-0"
                >
                  <Crown className="w-3.5 h-3.5" />
                  <span>Go unlimited — $9/mo</span>
                </Link>
              </div>
            ) : (
              <form
                onSubmit={handleSubmit}
                className="firstmate-composer relative flex items-center bg-surface border border-line rounded-2xl p-1.5 pr-2 shadow-sm transition-shadow"
              >
                <input
                  type="text"
                  aria-label="Ask FirstMate a question"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder={
                    activeIssueContext?.repo
                      ? `Ask FirstMate about ${activeIssueContext.repo}${activeIssueContext.issueNumber ? ` #${activeIssueContext.issueNumber}` : ""} (git, setup, tests, PR)...`
                      : "Find easy issues, start contributing, or ask about Git and PRs…"
                  }
                  disabled={isLoading}
                  className="min-w-0 flex-1 bg-transparent px-3 py-2 text-base sm:text-sm text-ink placeholder:text-muted disabled:opacity-50"
                />
                <button
                  type="submit"
                  aria-label="Send message"
                  disabled={isLoading || !input.trim()}
                  className="p-2 bg-action hover:bg-action-hover text-on-action rounded-[10px] flex items-center justify-center shrink-0 disabled:opacity-40 disabled:pointer-events-none transition-colors cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                </button>
              </form>
            )}

            <p className="text-[11px] text-muted text-center mt-3 font-mono">
              FirstMate can make mistakes. Verify critical git commands before running them locally.
            </p>
          </div>
        </div>
      </main>

      <MobileBottomNav />
    </div>
  );
};

export default AIPage;
