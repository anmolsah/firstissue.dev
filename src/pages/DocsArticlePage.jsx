import { ThemeToggle } from "../components/Valley";
import React, { useState, useEffect } from "react";
import { Link, useParams, useLocation } from "react-router-dom";
import {
  Home,
  ChevronRight,
  Menu,
  X,
  ArrowLeft,
  Copy,
  Check,
  ThumbsUp,
  ThumbsDown,
  Loader2,
  Link2,
  GitPullRequest,
} from "lucide-react";
import Footer from "../components/Footer";
import TechnicalDiagram from "../components/diagrams/TechnicalDiagrams";
import DocContributeModal from "../components/DocContributeModal";
import { docContent } from "../data/docContent";
import { supabase } from "../lib/supabase";

const DocsArticlePage = () => {
  const { section, article } = useParams();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [copiedCode, setCopiedCode] = useState(null);
  const [activeId, setActiveId] = useState("");
  const [isContributeModalOpen, setIsContributeModalOpen] = useState(false);

  const currentArticle = docContent[section]?.[article];
  const sectionData = docContent[section];

  useEffect(() => {
    if (copiedCode) {
      const timer = setTimeout(() => setCopiedCode(null), 2000);
      return () => clearTimeout(timer);
    }
  }, [copiedCode]);

  const copyToClipboard = (text, id) => {
    navigator.clipboard.writeText(text);
    setCopiedCode(id);
  };

  const [vote, setVote] = useState(null);
  const [votingType, setVotingType] = useState(null);
  const [voteStats, setVoteStats] = useState({ up: 0, down: 0 });

  const articleId = `${section}/${article}`;

  const fetchVotes = React.useCallback(async (signal) => {
    try {
      const { data, error } = await supabase
        .from("docs_feedback")
        .select("vote_type")
        .eq("article_id", articleId);
      if (signal?.aborted) return;

      if (error) throw error;

      const stats = data.reduce(
        (acc, curr) => {
          if (curr.vote_type === "up") acc.up++;
          if (curr.vote_type === "down") acc.down++;
          return acc;
        },
        { up: 0, down: 0 },
      );
      setVoteStats(stats);
    } catch (error) {
      console.error("Error fetching votes:", error);
    }
  }, [articleId]);

  useEffect(() => {
    setVote(null);
    setVoteStats({ up: 0, down: 0 });
    setVotingType(null);

    const controller = new AbortController();
    fetchVotes(controller.signal);
    const savedVote = localStorage.getItem(`docs-vote-${articleId}`);
    if (savedVote) setVote(savedVote);
    return () => controller.abort();
  }, [articleId, fetchVotes]);

  useEffect(() => {
    if (currentArticle) {
      document.title = `${currentArticle.title} | FirstIssue.dev Docs`;
      const metaDesc = document.querySelector('meta[name="description"]');
      if (metaDesc) {
        metaDesc.setAttribute(
          "content",
          currentArticle.description ||
            `Read about ${currentArticle.title} on the FirstIssue.dev developer guides.`,
        );
      }
    }
  }, [currentArticle]);

  useEffect(() => {
    if (location.hash && currentArticle) {
      const timer = setTimeout(() => {
        const id = decodeURIComponent(location.hash.replace("#", ""));
        const element = document.getElementById(id);
        if (element) {
          element.scrollIntoView({ behavior: "smooth" });
        }
      }, 400);
      return () => clearTimeout(timer);
    }
  }, [location.hash, currentArticle]);

  useEffect(() => {
    if (!currentArticle) return;

    const h2s = currentArticle.content.filter(
      (block) => block.type === "heading" && block.level === 2,
    );

    if (h2s.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            setActiveId(entry.target.id);
          }
        });
      },
      { rootMargin: "-80px 0px -70% 0px", threshold: 0.1 },
    );

    h2s.forEach((heading) => {
      const id = heading.text.toLowerCase().replace(/[^a-z0-9]+/g, "-");
      const el = document.getElementById(id);
      if (el) observer.observe(el);
    });

    return () => observer.disconnect();
  }, [currentArticle]);

  const handleVote = async (type) => {
    if (votingType) return;
    setVotingType(type);

    try {
      const { error } = await supabase
        .from("docs_feedback")
        .insert([{ article_id: articleId, vote_type: type }]);

      if (error) throw error;

      setVote(type);
      localStorage.setItem(`docs-vote-${articleId}`, type);
      fetchVotes();
    } catch (error) {
      console.error("Error submitting vote:", error);
    } finally {
      setVotingType(null);
    }
  };

  const getDynamicUpdatedDate = (staticDate) => {
    const now = new Date();
    if (staticDate?.includes("day")) {
      const days = parseInt(staticDate) || 1;
      now.setDate(now.getDate() - days);
    } else if (staticDate?.includes("week")) {
      const weeks = parseInt(staticDate) || 1;
      now.setDate(now.getDate() - weeks * 7);
    }

    return now.toLocaleDateString("en-US", {
      month: "long",
      day: "numeric",
      year: "numeric",
    });
  };

  if (!currentArticle) {
    return (
      <main className="min-h-screen bg-paper flex items-center justify-center px-4 text-ink">
        <div className="text-center max-w-md p-8 bg-surface border border-line rounded-[10px]">
          <h1 className="text-2xl font-bold text-ink mb-3 text-balance">
            Article Not Found
          </h1>
          <p className="text-sm text-subtle mb-6 text-pretty">
            The documentation article you&apos;re looking for doesn&apos;t exist.
          </p>
          <Link
            to="/docs"
            className="inline-flex items-center justify-center px-5 py-2.5 bg-action hover:bg-action-hover text-on-action rounded-[10px] text-xs font-semibold transition-colors"
          >
            Back to Documentation
          </Link>
        </div>
      </main>
    );
  }

  const CodeBlock = ({ children, language = "bash", id }) => (
    <div className="relative border border-line bg-well rounded-[10px] overflow-hidden my-6 w-full max-w-full">
      <div className="flex items-center justify-between bg-surface px-4 py-2 border-b border-hairline">
        <span className="text-xs text-muted font-mono uppercase tracking-wider">
          {language}
        </span>
        <button
          type="button"
          onClick={() => copyToClipboard(children, id)}
          aria-label={`Copy ${language} snippet`}
          className="flex items-center gap-1.5 text-xs font-mono text-subtle hover:text-ink transition-colors py-0.5 px-2 bg-tint border border-line rounded-[10px] cursor-pointer"
        >
          {copiedCode === id ? (
            <>
              <Check className="w-3 h-3 text-positive" />
              <span className="text-positive font-medium">Copied</span>
            </>
          ) : (
            <>
              <Copy className="w-3 h-3" />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>
      <pre className="p-4 overflow-x-auto font-mono text-[13px] text-ink leading-relaxed bg-well w-full max-w-full">
        <code className="block w-full overflow-x-auto">{children}</code>
      </pre>
    </div>
  );

  const h2Headings = currentArticle.content.filter(
    (block) => block.type === "heading" && block.level === 2,
  );

  return (
    <div className="min-h-screen bg-paper overflow-x-hidden text-ink font-sans">
      {/* Header */}
      <header className="border-b border-hairline bg-paper sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 sm:gap-2 text-xs sm:text-sm text-subtle min-w-0 overflow-hidden font-mono">
            <Link
              to="/docs"
              aria-label="Documentation home"
              className="hover:text-action transition-colors shrink-0 inline-flex items-center"
            >
              <Home className="w-3.5 h-3.5" />
            </Link>
            <ChevronRight className="w-3 h-3 text-muted shrink-0" />
            <Link
              to="/docs"
              className="hover:text-ink transition-colors hidden sm:inline-block"
            >
              Docs
            </Link>
            <ChevronRight className="w-3 h-3 text-muted shrink-0 hidden sm:inline-block" />
            <Link
              to={`/docs/${section}`}
              className="hover:text-ink transition-colors inline-block truncate max-w-[150px]"
            >
              {sectionData?.title}
            </Link>
            <ChevronRight className="w-3 h-3 text-muted shrink-0" />
            <span className="text-ink font-medium truncate max-w-[260px]">
              {currentArticle.title}
            </span>
          </div>

          <ThemeToggle />
          <button
            type="button"
            onClick={() => setSidebarOpen(!sidebarOpen)}
            className="lg:hidden p-2 text-subtle hover:text-ink rounded-[10px] hover:bg-tint transition-colors shrink-0 -mr-2 cursor-pointer"
            aria-label="Toggle documentation menu"
            aria-expanded={sidebarOpen}
          >
            {sidebarOpen ? (
              <X className="w-5 h-5" />
            ) : (
              <Menu className="w-5 h-5" />
            )}
          </button>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
        <div className="flex flex-col lg:flex-row gap-8 justify-between">
          {/* Mobile Sidebar Overlay */}
          {sidebarOpen && (
            <div
              className="fixed inset-0 bg-black/75 z-40 lg:hidden"
              onClick={() => setSidebarOpen(false)}
            />
          )}

          {/* Sidebar (Left Column) */}
          <aside
            className={`
              fixed lg:static inset-y-0 left-0 z-50 lg:z-0
              w-64 shrink-0
              bg-paper lg:bg-transparent
              transform transition-transform duration-300 ease-in-out
              ${sidebarOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"}
              overflow-y-auto lg:overflow-visible
              border-r border-hairline lg:border-0
            `}
          >
            <div className="lg:sticky lg:top-24 p-6 lg:p-0">
              <Link
                to="/docs"
                className="flex items-center gap-2 text-subtle hover:text-action transition-colors mb-6 text-xs font-mono"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Back to Docs</span>
              </Link>

              {sectionData && (
                <div className="space-y-2">
                  <div className="px-2.5 py-1 text-xs font-mono font-semibold text-muted uppercase tracking-wider">
                    {sectionData.title}
                  </div>
                  <nav aria-label="Section articles" className="space-y-1">
                    {Object.entries(docContent[section] || {}).map(
                      ([key, articleData]) => {
                        if (key === "title" || key === "icon" || key === "color") {
                          return null;
                        }

                        const isCurrent = key === article;
                        return (
                          <Link
                            key={key}
                            to={`/docs/${section}/${key}`}
                            onClick={() => setSidebarOpen(false)}
                            aria-current={isCurrent ? "page" : undefined}
                            className={`block px-2.5 py-1.5 text-xs rounded-[10px] transition-colors border ${
                              isCurrent
                                ? "text-action bg-tint border-action/50 font-semibold"
                                : "text-subtle hover:text-ink hover:bg-surface border-transparent hover:border-line"
                            }`}
                          >
                            {articleData.title}
                          </Link>
                        );
                      },
                    )}
                  </nav>
                </div>
              )}
            </div>
          </aside>

          {/* Main Article Container (Center Column) */}
          <main className="flex-1 min-w-0 max-w-[740px] mx-auto lg:mx-0 w-full overflow-hidden">
            <article>
              {/* Article Header */}
              <div className="mb-8">
                <div className="flex items-center gap-3 mb-4 font-mono">
                  <span className="text-xs text-action font-semibold uppercase tracking-wider px-2.5 py-0.5 bg-surface border border-line rounded-[10px]">
                    {sectionData?.title}
                  </span>
                  <span className="text-edge">·</span>
                  <span className="text-xs text-muted font-medium">
                    {currentArticle.readTime}
                  </span>
                </div>

                <h1 className="text-3xl sm:text-4xl font-extrabold text-ink tracking-tight mb-3 text-balance">
                  {currentArticle.title}
                </h1>

                {currentArticle.description && (
                  <p className="text-base sm:text-lg text-subtle mb-6 max-w-[54ch] leading-relaxed text-pretty">
                    {currentArticle.description}
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-4 text-xs text-muted font-mono pb-6 border-b border-hairline">
                  <span>Updated {getDynamicUpdatedDate(currentArticle.updated)}</span>
                  {currentArticle.difficulty && (
                    <>
                      <span className="text-edge">·</span>
                      <span
                        className={`px-2 py-0.5 rounded-[10px] text-xs font-semibold border ${
                          currentArticle.difficulty === "Beginner"
                            ? "bg-positive/10 border-positive/30 text-positive"
                            : currentArticle.difficulty === "Intermediate"
                              ? "bg-warning/10 border-warning/30 text-warning"
                              : "bg-danger/10 border-danger/30 text-danger"
                        }`}
                      >
                        {currentArticle.difficulty}
                      </span>
                    </>
                  )}
                </div>
              </div>

              {/* Article Content */}
              <div className="max-w-none w-full break-words">
                {currentArticle.content.map((block, index) => {
                  switch (block.type) {
                    case "heading": {
                      const HeadingTag = `h${block.level}`;
                      const headingId =
                        block.level === 2
                          ? block.text.toLowerCase().replace(/[^a-z0-9]+/g, "-")
                          : undefined;
                      return (
                        <div
                          key={index}
                          className={`group relative flex items-center gap-2 ${
                            block.level === 2
                              ? "mt-9 mb-4 border-b border-hairline pb-2"
                              : block.level === 3
                                ? "mt-6 mb-3"
                                : "mt-4 mb-2"
                          }`}
                        >
                          <HeadingTag
                            id={headingId}
                            className={`font-bold text-ink scroll-mt-24 text-balance ${
                              block.level === 2
                                ? "text-2xl"
                                : block.level === 3
                                  ? "text-xl"
                                  : "text-lg"
                            }`}
                          >
                            {block.text}
                          </HeadingTag>
                          {block.level === 2 && headingId && (
                            <a
                              href={`#${headingId}`}
                              className="opacity-0 group-hover:opacity-100 focus:opacity-100 text-muted hover:text-action transition-opacity p-1"
                              aria-label={`Copy anchor link to ${block.text}`}
                            >
                              <Link2 className="w-4 h-4" />
                            </a>
                          )}
                        </div>
                      );
                    }

                    case "paragraph":
                      return (
                        <p
                          key={index}
                          className="text-ink/90 mb-4 leading-[1.7] text-base max-w-[54ch] break-words text-pretty"
                        >
                          {block.text}
                        </p>
                      );

                    case "code":
                      return (
                        <div key={index} className="mb-6 w-full max-w-full overflow-hidden">
                          <CodeBlock language={block.language} id={`code-${index}`}>
                            {block.code}
                          </CodeBlock>
                        </div>
                      );

                    case "list": {
                      const ListTag = block.ordered ? "ol" : "ul";
                      return (
                        <ListTag
                          key={index}
                          className={`mb-5 space-y-2 max-w-[54ch] ${
                            block.ordered ? "list-decimal pl-5" : "list-disc pl-5"
                          } text-base`}
                        >
                          {block.items.map((item, itemIndex) => (
                            <li
                              key={itemIndex}
                              className="text-ink/90 pl-1 break-words leading-[1.65] text-pretty"
                            >
                              {item}
                            </li>
                          ))}
                        </ListTag>
                      );
                    }

                    case "callout": {
                      const variantStyles =
                        block.variant === "warning"
                          ? "border-warning/40 bg-warning/5 text-warning"
                          : block.variant === "error"
                            ? "border-danger/40 bg-danger/5 text-danger"
                            : block.variant === "success"
                              ? "border-positive/40 bg-positive/5 text-positive"
                              : "border-action/40 bg-action/5 text-action";

                      const tagLabel =
                        block.variant === "warning"
                          ? "CAUTION"
                          : block.variant === "error"
                            ? "CRITICAL"
                            : block.variant === "success"
                              ? "TIP"
                              : "NOTE";

                      return (
                        <div
                          key={index}
                          className={`p-4 rounded-[10px] border mb-6 max-w-[56ch] ${variantStyles}`}
                        >
                          <div className="flex items-center gap-2 mb-1.5">
                            <span className="text-xs font-mono font-bold uppercase tracking-wider">
                              [{tagLabel}]
                            </span>
                            <p className="font-semibold text-ink text-sm break-words">
                              {block.title}
                            </p>
                          </div>
                          <p className="text-sm text-subtle leading-relaxed max-w-[50ch] break-words text-pretty">
                            {block.text}
                          </p>
                        </div>
                      );
                    }

                    case "diagram":
                      return (
                        <figure key={index} className="my-6">
                          <TechnicalDiagram id={block.diagramId} />
                          {block.caption && (
                            <figcaption className="text-center text-xs text-muted mt-2.5 font-mono max-w-[54ch] mx-auto text-pretty">
                              {block.caption}
                            </figcaption>
                          )}
                        </figure>
                      );

                    case "image":
                      return (
                        <figure
                          key={index}
                          className="my-6 rounded-[10px] overflow-hidden border border-line bg-surface p-2"
                        >
                          <img
                            src={block.src}
                            alt={block.alt || "Documentation illustration"}
                            className="w-full h-auto rounded-[5px] max-h-[500px] object-contain mx-auto"
                          />
                          {block.caption && (
                            <figcaption className="text-center text-xs text-muted mt-2 font-mono max-w-[54ch] mx-auto text-pretty">
                              {block.caption}
                            </figcaption>
                          )}
                        </figure>
                      );

                    default:
                      return null;
                  }
                })}
              </div>

              {/* Article Footer (Helpful rating) */}
              <div className="mt-12 pt-8 border-t border-hairline">
                <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
                  <div className="flex items-center gap-4">
                    <span className="text-xs sm:text-sm text-subtle font-medium">
                      Was this article helpful?
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        aria-label="Mark article helpful"
                        onClick={() => handleVote("up")}
                        disabled={vote !== null || votingType !== null}
                        className={`flex items-center gap-2 px-3 py-1.5 rounded-[10px] border text-xs font-mono font-medium transition-colors cursor-pointer ${
                          vote === "up"
                            ? "bg-positive/10 border-positive/40 text-positive font-semibold"
                            : "bg-surface border-line text-subtle hover:text-ink hover:border-edge"
                        } disabled:cursor-default`}
                      >
                        {votingType === "up" ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <ThumbsUp className="w-3.5 h-3.5" />
                        )}
                        <span className="tabular-nums">{voteStats.up}</span>
                      </button>
                      <button
                        type="button"
                        aria-label="Mark article unhelpful"
                        onClick={() => handleVote("down")}
                        disabled={vote !== null || votingType !== null}
                        className={`flex items-center gap-2 px-3 py-1.5 rounded-[10px] border text-xs font-mono font-medium transition-colors cursor-pointer ${
                          vote === "down"
                            ? "bg-danger/10 border-danger/40 text-danger font-semibold"
                            : "bg-surface border-line text-subtle hover:text-ink hover:border-edge"
                        } disabled:cursor-default`}
                      >
                        {votingType === "down" ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <ThumbsDown className="w-3.5 h-3.5" />
                        )}
                        <span className="tabular-nums">{voteStats.down}</span>
                      </button>
                    </div>
                  </div>
                  {vote && (
                    <span className="text-xs font-mono text-action font-medium">
                      Thanks for your feedback!
                    </span>
                  )}
                </div>

                <div className="mt-5 pt-4 border-t border-hairline/70 flex flex-wrap items-center justify-between gap-3 text-xs text-muted">
                  <span>Want to improve this guide or add a new one?</span>
                  <button
                    type="button"
                    onClick={() => setIsContributeModalOpen(true)}
                    className="inline-flex items-center gap-2 px-3.5 py-2 bg-surface hover:bg-tint border border-line hover:border-action/60 text-ink hover:text-action rounded-[10px] font-mono text-xs font-semibold transition-colors cursor-pointer"
                  >
                    <GitPullRequest className="w-3.5 h-3.5 text-action" />
                    Contribute to this doc
                  </button>
                </div>
              </div>
            </article>
          </main>

          {/* Table of Contents (Right Column) */}
          {h2Headings.length > 0 && (
            <aside className="hidden xl:block w-60 shrink-0 sticky top-24 self-start">
              <div className="p-4 rounded-[10px] bg-surface border border-hairline space-y-3">
                <h2 className="text-xs font-mono font-semibold text-muted uppercase tracking-wider">
                  On this page
                </h2>
                <ul className="space-y-1.5">
                  {h2Headings.map((heading, i) => {
                    const headingId = heading.text
                      .toLowerCase()
                      .replace(/[^a-z0-9]+/g, "-");
                    const isActive = activeId === headingId;
                    return (
                      <li key={i}>
                        <a
                          href={`#${headingId}`}
                          className={`block text-xs transition-colors py-1 px-2 rounded-[10px] ${
                            isActive
                              ? "text-action bg-tint font-semibold"
                              : "text-subtle hover:text-ink"
                          }`}
                          onClick={(e) => {
                            e.preventDefault();
                            document.getElementById(headingId)?.scrollIntoView({
                              behavior: "smooth",
                            });
                            setActiveId(headingId);
                          }}
                        >
                          {heading.text}
                        </a>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </aside>
          )}
        </div>
      </div>

      <Footer />

      <DocContributeModal
        isOpen={isContributeModalOpen}
        onClose={() => setIsContributeModalOpen(false)}
        section={section}
        article={article}
      />
    </div>
  );
};

export default DocsArticlePage;
