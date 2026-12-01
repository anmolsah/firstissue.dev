import React, { useState, useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { AnimatePresence, motion as Motion } from "framer-motion";
import { useAuth } from "../contexts/AuthContext";
import ComparisonSection from "../components/ComparisonSection";
import TimelineFeatures from "../components/TimelineFeatures";
import ContributionKitShowcase from "../components/ContributionKitShowcase";
import ContributionTree from "../components/ContributionTree";
import TrustedByMarquee from "../components/TrustedByMarquee";
import AddProjectModal from "../components/AddProjectModal";
import { ArrowRight, Check, Copy, ExternalLink, Plus, Terminal } from "lucide-react";

const DISPATCH_QUEUE = [
  {
    id: "react-31402",
    repo: "facebook/react",
    issueNum: "#31402",
    title: "Restore keyboard focus trap in strict Suspense test",
    stack: "TypeScript",
    status: "READY",
    estTime: "EST. 45 MIN",
    summary:
      "Plain summary: add a regression unit test asserting keyboard focus stays inside the dialog node when an inner async child suspends twice.",
    commands: [
      "git clone --depth=1 https://github.com/facebook/react",
      "yarn install --frozen-lockfile",
      "yarn test ReactSuspense-test.js",
    ],
    files: [
      "packages/react-reconciler/src/ReactFiberCommitWork.js",
      "packages/react-dom/src/__tests__/ReactSuspense-test.js",
    ],
  },
  {
    id: "fastapi-12894",
    repo: "tiangolo/fastapi",
    issueNum: "#12894",
    title: "Clarify async dependency cleanup docs example",
    stack: "Python",
    status: "READY",
    estTime: "EST. 30 MIN",
    summary:
      "Plain summary: update the yield-dependency teardown snippet under Advanced Dependencies to pass pytest strict async fixture checks.",
    commands: [
      "git clone --depth=1 https://github.com/tiangolo/fastapi",
      "pip install -e .[dev]",
      "pytest tests/test_tutorial/test_dependencies/",
    ],
    files: [
      "docs/en/docs/tutorial/dependencies/dependencies-with-yield.md",
      "docs_src/dependencies/tutorial008_an_py39.py",
    ],
  },
  {
    id: "nextjs-71920",
    repo: "vercel/next.js",
    issueNum: "#71920",
    title: "Handle empty locale segment in static export check",
    stack: "TypeScript",
    status: "READY",
    estTime: "EST. 60 MIN",
    summary:
      "Plain summary: guard against an empty string in normalized locale prefixes before running static HTML path resolution.",
    commands: [
      "git clone --depth=1 https://github.com/vercel/next.js",
      "pnpm install --frozen-lockfile",
      "pnpm test-unit test/unit/normalize-locale-path.test.ts",
    ],
    files: [
      "packages/next/src/shared/lib/i18n/normalize-locale-path.ts",
      "test/unit/normalize-locale-path.test.ts",
    ],
  },
  {
    id: "tailwind-15038",
    repo: "tailwindlabs/tailwindcss",
    issueNum: "#15038",
    title: "Fix focus-visible variant order in container plugin",
    stack: "Rust / TS",
    status: "CLAIMED",
    estTime: "EST. 50 MIN",
    summary:
      "Plain summary: align variant sorting weights so focus-visible rules consistently emit after hover utilities inside @container blocks.",
    commands: [
      "git clone --depth=1 https://github.com/tailwindlabs/tailwindcss",
      "pnpm install",
      "pnpm --filter tailwindcss test variant-order",
    ],
    files: [
      "packages/tailwindcss/src/variants.ts",
      "packages/tailwindcss/src/variants.test.ts",
    ],
  },
  {
    id: "supabase-30118",
    repo: "supabase/supabase",
    issueNum: "#30118",
    title: "Add CLI validation hint for missing local studio port",
    stack: "Go / TS",
    status: "READY",
    estTime: "EST. 35 MIN",
    summary:
      "Plain summary: print an actionable warning and fallback port suggestion when Docker binds an occupied local studio port.",
    commands: [
      "git clone --depth=1 https://github.com/supabase/cli",
      "go test ./internal/start/...",
      "go run . start --help",
    ],
    files: [
      "internal/start/start.go",
      "internal/start/start_test.go",
    ],
  },
];

const WALKTHROUGH_POSTER_URL =
  "https://res.cloudinary.com/dl3czd3ib/video/upload/f_auto,q_auto,w_1440,c_limit,so_0/v1795534742/Screen_Recording_2026-11-24_205943_hwbvkn.jpg";
const WALKTHROUGH_OPTIMIZED_URL =
  "https://res.cloudinary.com/dl3czd3ib/video/upload/f_auto,q_auto:good,vc_auto,w_1440,c_limit,ac_none/v1795534742/Screen_Recording_2026-11-24_205943_hwbvkn.mp4";
const WALKTHROUGH_RAW_URL =
  "https://res.cloudinary.com/dl3czd3ib/video/upload/v1795534742/Screen_Recording_2026-11-24_205943_hwbvkn.mp4";

const AUTO_CYCLE_MS = 4500;

const LandingPage = () => {
  const { user } = useAuth();
  const [selectedId, setSelectedId] = useState(DISPATCH_QUEUE[0].id);
  const [isQueuePaused, setIsQueuePaused] = useState(false);
  const [copiedCmds, setCopiedCmds] = useState(false);
  const [addProjectOpen, setAddProjectOpen] = useState(false);
  const walkthroughVideoRef = useRef(null);
  const [videoSrc, setVideoSrc] = useState(null);
  const contributorCounterRef = useRef(null);
  const [contributorCount, setContributorCount] = useState(0);

  // Auto-cycle the interactive dispatch queue & kit preview
  useEffect(() => {
    if (isQueuePaused) return undefined;
    if (
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
    ) {
      return undefined;
    }

    const timer = setInterval(() => {
      setSelectedId((currentId) => {
        const currentIndex = DISPATCH_QUEUE.findIndex((item) => item.id === currentId);
        const nextIndex = (currentIndex + 1) % DISPATCH_QUEUE.length;
        return DISPATCH_QUEUE[nextIndex].id;
      });
    }, AUTO_CYCLE_MS);

    return () => clearInterval(timer);
  }, [isQueuePaused]);

  // Animate the 2,000+ contributor counter from 0 to 2000 when scrolled into view
  useEffect(() => {
    const el = contributorCounterRef.current;
    const target = 2000;
    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    if (prefersReduced || !el || typeof IntersectionObserver === "undefined") {
      setContributorCount(target);
      return undefined;
    }

    let rafId = null;
    let hasAnimated = false;

    const startAnimation = () => {
      if (hasAnimated) return;
      hasAnimated = true;
      const duration = 1500;
      const startTime = performance.now();

      const tick = (now) => {
        const elapsed = now - startTime;
        const progress = Math.min(elapsed / duration, 1);
        const eased = 1 - Math.pow(1 - progress, 3);
        setContributorCount(Math.round(eased * target));
        if (progress < 1) {
          rafId = requestAnimationFrame(tick);
        }
      };

      rafId = requestAnimationFrame(tick);
    };

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          startAnimation();
          observer.disconnect();
        }
      },
      { threshold: 0.2 }
    );

    observer.observe(el);
    return () => {
      observer.disconnect();
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, []);

  useEffect(() => {
    const videoEl = walkthroughVideoRef.current;
    if (!videoEl || typeof IntersectionObserver === "undefined") {
      setVideoSrc(WALKTHROUGH_OPTIMIZED_URL);
      return undefined;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const [entry] = entries;
        if (!entry) return;

        if (entry.isIntersecting) {
          setVideoSrc((prev) => prev || WALKTHROUGH_OPTIMIZED_URL);
          const playPromise = videoEl.play();
          if (playPromise && typeof playPromise.catch === "function") {
            playPromise.catch(() => {});
          }
        } else if (!videoEl.paused) {
          videoEl.pause();
        }
      },
      { rootMargin: "400px 0px", threshold: 0.05 }
    );

    observer.observe(videoEl);
    return () => observer.disconnect();
  }, []);

  const selectedDispatch =
    DISPATCH_QUEUE.find((item) => item.id === selectedId) || DISPATCH_QUEUE[0];

  const handleCopyCommands = () => {
    navigator.clipboard.writeText(selectedDispatch.commands.join("\n"));
    setCopiedCmds(true);
    setTimeout(() => setCopiedCmds(false), 1800);
  };

  return (
    <main className="min-h-screen bg-[#0F0F0F] text-[#F4F4F0] overflow-x-hidden">
      {/* Hero + Live Merge Dispatch Board */}
      <section className="pt-[88px] sm:pt-[96px] pb-12 sm:pb-16 px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto flex flex-col gap-8">
          {/* Asymmetric Editorial Grid (7 / 5) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-end">
            <div className="lg:col-span-7">
              <h1 className="text-[clamp(2.25rem,4.5vw,3.875rem)] font-bold tracking-[-0.035em] leading-[1.02] text-[#F4F4F0] text-balance">
                Ship your first merged open-source pull request.
              </h1>
            </div>

            <div className="lg:col-span-5 flex flex-col gap-5">
              <p className="text-base sm:text-[17px] leading-[1.5] text-[#A8ADB6] max-w-[60ch] text-pretty">
                Curated active GitHub issues vetted for starter clarity, paired
                with setup commands, likely files, and verified PR credentials.
              </p>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                <Link
                  to="/explore"
                  className="px-5 py-3 bg-[#DAFA9C] hover:bg-[#C7F275] text-[#0F0F0F] text-sm font-semibold rounded-[4px] transition-colors inline-flex items-center justify-center gap-2 min-h-[44px]"
                >
                  <span>Browse 1,420 Ready Issues</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
                <a
                  href="#contribution-kit-showcase"
                  onClick={(e) => {
                    e.preventDefault();
                    document
                      .getElementById("contribution-kit-showcase")
                      ?.scrollIntoView({ behavior: "smooth" });
                  }}
                  className="px-5 py-3 bg-[#141518] hover:bg-[#1C1E23] border border-[#2B2E36] hover:border-[#3A3E48] text-[#F4F4F0] text-sm font-medium rounded-[4px] transition-colors text-center inline-flex items-center justify-center min-h-[44px]"
                >
                  Inspect Contribution Kit
                </a>
              </div>

              <div className="font-mono text-xs text-[#8C929C] flex flex-wrap gap-x-6 gap-y-2 tabular-nums">
                <span>
                  <strong className="text-[#F4F4F0] font-medium">1,420</strong>{" "}
                  active beginner issues
                </span>
                <span>
                  <strong className="text-[#F4F4F0] font-medium">$0</strong>{" "}
                  core · $9/mo Supporter
                </span>
                <button
                  type="button"
                  onClick={() => setAddProjectOpen(true)}
                  className="text-[#DAFA9C] hover:text-[#C7F275] underline underline-offset-4 transition-colors cursor-pointer"
                >
                  Maintaining a repo? Add your project →
                </button>
              </div>
            </div>
          </div>

          {/* Interactive Dispatch Queue + Kit Inspector */}
          <div
            className="bg-[#141518] border border-[#2B2E36] rounded-[4px] grid grid-cols-1 lg:grid-cols-12 overflow-hidden"
            role="region"
            aria-label="Interactive issue dispatch queue"
            onMouseEnter={() => setIsQueuePaused(true)}
            onMouseLeave={() => setIsQueuePaused(false)}
            onFocus={() => setIsQueuePaused(true)}
            onBlur={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget)) {
                setIsQueuePaused(false);
              }
            }}
          >
            {/* Left Queue (7 cols) */}
            <div className="lg:col-span-7 border-b lg:border-b-0 lg:border-r border-[#2B2E36] flex flex-col">
              <div className="hidden sm:grid sm:grid-cols-12 px-5 py-3 border-b border-[#2B2E36] bg-[#17181B] font-mono text-xs text-[#8C929C] uppercase tracking-wider">
                <span className="col-span-3">Repository</span>
                <span className="col-span-5">Issue Brief</span>
                <span className="col-span-2">Stack</span>
                <span className="col-span-2 text-right">Dispatch</span>
              </div>

              <div className="divide-y divide-[#22242A]">
                {DISPATCH_QUEUE.map((row) => {
                  const active = row.id === selectedDispatch.id;
                  return (
                    <button
                      key={row.id}
                      type="button"
                      onClick={() => setSelectedId(row.id)}
                      aria-pressed={active}
                      className={`relative w-full text-left px-4 sm:px-5 py-3.5 transition-colors cursor-pointer grid grid-cols-1 sm:grid-cols-12 gap-1.5 sm:gap-3 items-center overflow-hidden ${
                        active
                          ? "bg-[#1C1E23]"
                          : "bg-transparent hover:bg-[#17181B]"
                      }`}
                    >
                      {active && !isQueuePaused && (
                        <Motion.span
                          key={`${row.id}-progress`}
                          initial={{ scaleX: 0 }}
                          animate={{ scaleX: 1 }}
                          transition={{ duration: AUTO_CYCLE_MS / 1000, ease: "linear" }}
                          className="absolute bottom-0 left-0 right-0 h-[2px] bg-[#DAFA9C]/60 origin-left pointer-events-none"
                          aria-hidden="true"
                        />
                      )}
                      <span className="sm:col-span-3 font-mono text-xs text-[#F4F4F0] flex items-center gap-2 min-w-0">
                        <span
                          className={`w-1.5 h-1.5 rounded-full shrink-0 transition-colors ${
                            active ? "bg-[#DAFA9C]" : "bg-[#3A3E48]"
                          }`}
                          aria-hidden="true"
                        />
                        <span className="truncate">{row.repo}</span>
                      </span>

                      <span className="sm:col-span-5 text-sm text-[#F4F4F0] sm:truncate min-w-0">
                        <span className="font-mono text-xs text-[#8C929C] mr-1.5 tabular-nums">
                          {row.issueNum}
                        </span>
                        {row.title}
                      </span>

                      <span className="hidden sm:block sm:col-span-2 font-mono text-xs text-[#A8ADB6]">
                        {row.stack}
                      </span>

                      <span className="sm:col-span-2 flex sm:justify-end">
                        <span
                          className={`font-mono text-xs px-2 py-0.5 rounded-[4px] border tabular-nums ${
                            row.status === "READY"
                              ? "bg-[#34D399]/10 text-[#34D399] border-[#34D399]/30"
                              : "bg-[#F59E0B]/10 text-[#F59E0B] border-[#F59E0B]/30"
                          }`}
                        >
                          {row.status}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Right Kit Inspector (5 cols) */}
            <div className="lg:col-span-5 p-5 sm:p-6 flex flex-col justify-between gap-4 bg-[#17181B]">
              <AnimatePresence mode="wait">
                <Motion.div
                  key={selectedDispatch.id}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.22, ease: "easeOut" }}
                  className="space-y-4"
                >
                  <div className="flex flex-wrap justify-between items-center gap-2 pb-3 border-b border-[#22242A]">
                    <div className="flex items-center gap-2 min-w-0">
                      <Terminal className="w-4 h-4 text-[#DAFA9C] shrink-0" />
                      <h2 className="text-sm font-semibold text-[#F4F4F0] truncate">
                        Contribution Kit · {selectedDispatch.repo}{" "}
                        {selectedDispatch.issueNum}
                      </h2>
                    </div>
                    <span className="font-mono text-xs text-[#DAFA9C] tabular-nums shrink-0">
                      {selectedDispatch.estTime}
                    </span>
                  </div>

                  <p className="text-sm leading-relaxed text-[#A8ADB6] max-w-[60ch] text-pretty">
                    {selectedDispatch.summary}
                  </p>

                  <div className="bg-[#0B0C0E] border-y border-[#22242A] -mx-5 sm:-mx-6 overflow-hidden">
                    <div className="flex items-center justify-between px-5 sm:px-6 py-2 border-b border-[#22242A] bg-[#141518]">
                      <span className="font-mono text-xs text-[#8C929C] uppercase tracking-wider">
                        Setup Commands
                      </span>
                      <button
                        type="button"
                        onClick={handleCopyCommands}
                        className="inline-flex items-center gap-1 font-mono text-xs text-[#A8ADB6] hover:text-[#DAFA9C] transition-colors cursor-pointer"
                      >
                        {copiedCmds ? (
                          <>
                            <Check className="w-3 h-3 text-[#34D399]" />
                            <span className="text-[#34D399]">Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" />
                            <span>Copy</span>
                          </>
                        )}
                      </button>
                    </div>
                    <pre className="px-5 sm:px-6 py-3.5 font-mono text-xs leading-relaxed text-[#F4F4F0] overflow-x-auto">
                      <code>{selectedDispatch.commands.join("\n")}</code>
                    </pre>
                  </div>

                  <div className="space-y-1.5">
                    <p className="font-mono text-xs text-[#8C929C] uppercase tracking-wider">
                      Candidate Files
                    </p>
                    <div className="flex flex-col gap-1 font-mono text-xs text-[#DAFA9C]">
                      {selectedDispatch.files.map((file) => (
                        <span key={file} className="truncate" title={file}>
                          {file}
                        </span>
                      ))}
                    </div>
                  </div>
                </Motion.div>
              </AnimatePresence>

              <div className="pt-3 border-t border-[#22242A] flex items-center justify-end gap-3">
                <Link
                  to="/explore"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#DAFA9C] hover:text-[#C7F275] transition-colors shrink-0"
                >
                  <span>Open full queue</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Trusted By Marquee */}
      <TrustedByMarquee />

      {/* Product Walkthrough Clip */}
      <section className="py-16 px-4 sm:px-6 lg:px-8 border-b border-[#22242A]">
        <div className="max-w-6xl mx-auto">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
            <div>
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#F4F4F0] text-balance">
                From issue triage to merged PR verification.
              </h2>
            </div>
            <Link
              to="/explore"
              className="text-xs font-mono text-[#A8ADB6] hover:text-[#DAFA9C] transition-colors inline-flex items-center gap-1 shrink-0"
            >
              <span>Launch live workspace</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="video-animated-border transform-gpu">
            <div className="rounded-[4.5px] overflow-hidden bg-[#0B0C0E]">
              <video
                ref={walkthroughVideoRef}
                src={videoSrc || undefined}
                poster={WALKTHROUGH_POSTER_URL}
                preload={videoSrc ? "auto" : "none"}
                onLoadedData={(e) => {
                  const playPromise = e.currentTarget.play();
                  if (playPromise && typeof playPromise.catch === "function") {
                    playPromise.catch(() => {});
                  }
                }}
                onError={() => {
                  if (videoSrc !== WALKTHROUGH_RAW_URL) {
                    setVideoSrc(WALKTHROUGH_RAW_URL);
                  }
                }}
                aria-label="FirstIssue.dev Workspace Walkthrough"
                className="w-full h-auto object-contain block"
                autoPlay
                loop
                muted
                playsInline
                disablePictureInPicture
                disableRemotePlayback
              />
            </div>
          </div>
        </div>
      </section>

      {/* Core Feature Modules */}
      <TimelineFeatures />

      {/* Contribution Kit Deep Dive */}
      <ContributionKitShowcase />

      {/* Interactive Community Contribution Tree */}
      <ContributionTree />

      {/* Contributor Telemetry Ledger */}
      <section
        id="user-count-section"
        className="py-14 px-4 sm:px-6 lg:px-8 border-t border-[#22242A] bg-[#0F0F0F]"
      >
        <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-5 space-y-2.5">
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#F4F4F0] text-balance">
              Built for student and early-career contributors shipping public code.
            </h2>
            <p className="text-sm text-[#A8ADB6] max-w-[55ch] leading-relaxed text-pretty">
              Active tickets stay verified against GitHub GraphQL and REST endpoints so your effort goes into code review, not dead threads.
            </p>
          </div>

          <div
            ref={contributorCounterRef}
            className="lg:col-span-7 border border-[#2B2E36] bg-[#141518] rounded-[4px] grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-[#22242A]"
          >
            <div className="p-5">
              <p className="font-mono text-xl font-bold tabular-nums text-[#F4F4F0]">
                {contributorCount.toLocaleString()}+
              </p>
              <p className="text-xs text-[#A8ADB6] mt-1 leading-relaxed text-pretty">
                Active student and early-career open-source contributors
              </p>
            </div>
            <div className="p-5">
              <p className="font-mono text-xl font-bold tabular-nums text-[#DAFA9C]">
                1,420
              </p>
              <p className="text-xs text-[#A8ADB6] mt-1 leading-relaxed text-pretty">
                Unclaimed beginner issues indexed with setup hints
              </p>
            </div>
            <div className="p-5">
              <p className="font-mono text-xl font-bold tabular-nums text-[#34D399]">
                SHA-256
              </p>
              <p className="text-xs text-[#A8ADB6] mt-1 leading-relaxed text-pretty">
                GitHub PR state verification &amp; exportable PDF / PNG proof
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Platform Comparison */}
      <ComparisonSection />

      {/* Maintainer & Community Project Submission */}
      <section className="py-16 px-4 sm:px-6 lg:px-8 border-t border-[#22242A] bg-[#0F0F0F]">
        <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-6 space-y-4">
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#F4F4F0] text-balance">
              Open your repository to first-time contributors.
            </h2>
            <p className="text-sm sm:text-base text-[#A8ADB6] max-w-[56ch] leading-relaxed text-pretty">
              Maintainers and students can list active open-source projects on FirstIssue.dev so contributors find your starter issues with setup steps, health signals, and zero spam.
            </p>
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => setAddProjectOpen(true)}
                className="px-5 py-3 bg-[#DAFA9C] hover:bg-[#C7F275] text-[#0F0F0F] text-sm font-semibold rounded-[4px] transition-colors inline-flex items-center justify-center gap-2 min-h-[44px] cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Add Your Project</span>
              </button>
              <Link
                to="/explore?tab=community"
                className="px-5 py-3 bg-[#141518] hover:bg-[#1C1E23] border border-[#2B2E36] hover:border-[#3A3E48] text-[#F4F4F0] text-sm font-medium rounded-[4px] transition-colors inline-flex items-center justify-center gap-2 min-h-[44px]"
              >
                <span>Browse Community Repos</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>

          <div className="lg:col-span-6 bg-[#141518] border border-[#2B2E36] rounded-[4px] divide-y divide-[#22242A]">
            <div className="p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2.5">
                  <span className="font-mono text-xs px-2 py-0.5 rounded-[4px] bg-[#34D399]/10 text-[#34D399] border border-[#34D399]/30">
                    AUTO-CHECKED
                  </span>
                  <h3 className="text-sm font-semibold text-[#F4F4F0]">
                    Instant In-App Submission
                  </h3>
                </div>
                <p className="text-xs text-[#A8ADB6] leading-relaxed max-w-[52ch]">
                  Paste your GitHub repository URL. We verify OSI license, recent commits (≤6 mo), CONTRIBUTING.md, and ≥3 open beginner issues live via GitHub API.
                </p>
              </div>
              <span className="font-mono text-xs text-[#8C929C] tabular-nums shrink-0">
                ~10 sec
              </span>
            </div>

            <div className="p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2.5">
                  <span className="font-mono text-xs px-2 py-0.5 rounded-[4px] bg-[#DAFA9C]/10 text-[#DAFA9C] border border-[#DAFA9C]/30">
                    PR REGISTRY
                  </span>
                  <h3 className="text-sm font-semibold text-[#F4F4F0]">
                    Submit via GitHub Pull Request
                  </h3>
                </div>
                <p className="text-xs text-[#A8ADB6] leading-relaxed max-w-[52ch]">
                  Add your repo to <code className="font-mono text-[#F4F4F0]">data/community-projects.json</code> with our PR checklist—great for earning a merged OSS contribution too.
                </p>
              </div>
              <span className="font-mono text-xs text-[#8C929C] shrink-0">
                Git PR
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Final Conversion CTA */}
      <section className="py-20 px-4 sm:px-6 lg:px-8 border-t border-[#22242A] bg-[#0F0F0F]">
        <div className="max-w-6xl mx-auto bg-[#141518] border border-[#2B2E36] rounded-[4px] p-7 sm:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 space-y-5">
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#F4F4F0] text-balance">
              Open your first verified pull request this week.
            </h2>
            <p className="text-sm sm:text-base text-[#A8ADB6] max-w-[58ch] leading-relaxed text-pretty">
              Core issue discovery, bookmarking, status tracking, and GitHub-verified PR cards stay $0.
            </p>

            <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center pt-1">
              <Link
                to={user ? "/explore" : "/login"}
                className="px-6 py-3 bg-[#DAFA9C] hover:bg-[#C7F275] text-[#0F0F0F] rounded-[4px] font-semibold text-sm transition-colors inline-flex items-center justify-center gap-2 min-h-[44px]"
              >
                <span>{user ? "Open Workspace" : "Sign in with GitHub"}</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>

          <div className="lg:col-span-5 border-t lg:border-t-0 lg:border-l border-[#22242A] pt-6 lg:pt-0 lg:pl-8 font-mono text-xs space-y-3 text-[#A8ADB6]">
            <div className="flex items-start justify-between gap-4 pb-2.5 border-b border-[#22242A]">
              <span className="text-[#8C929C]">1. Pick ticket</span>
              <span className="text-[#F4F4F0] text-right">
                Filter unclaimed starter issues
              </span>
            </div>
            <div className="flex items-start justify-between gap-4 pb-2.5 border-b border-[#22242A]">
              <span className="text-[#8C929C]">2. Local kit</span>
              <span className="text-[#DAFA9C] text-right">
                Copy setup &amp; candidate files
              </span>
            </div>
            <div className="flex items-start justify-between gap-4">
              <span className="text-[#8C929C]">3. Ship &amp; prove</span>
              <span className="text-[#34D399] text-right">
                Sync merged PR digest
              </span>
            </div>
          </div>
        </div>
      </section>

      <AddProjectModal
        isOpen={addProjectOpen}
        onClose={() => setAddProjectOpen(false)}
        user={user}
      />
    </main>
  );
};

export default LandingPage;
