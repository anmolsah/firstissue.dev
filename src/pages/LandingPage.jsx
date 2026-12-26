import { ValleyHero, Companion, Pixel } from "../components/Valley";
import { lazy, Suspense, useRef, useState } from "react";
import FeaturedIssues from "../components/FeaturedIssues";
import { Link } from "react-router-dom";
import { useInView } from "../hooks/useInView";
import { useAuth } from "../contexts/AuthContext";
import TimelineFeatures from "../components/TimelineFeatures";
import ContributionKitShowcase from "../components/ContributionKitShowcase";
import ContributionTree from "../components/ContributionTree";
import TrustedByMarquee from "../components/TrustedByMarquee";
import { ArrowRight, Plus } from "lucide-react";
import { ALL_BADGES } from "../utils/badgeSystem";

const AddProjectModal = lazy(() => import("../components/AddProjectModal"));

const FEATURED_BADGES = ALL_BADGES.filter((badge) =>
  ["first-contribution", "first-merge", "contributor-100"].includes(badge.id)
);

// Maintainer-reported milestones. These are lower bounds, not live counters.
const milestones = [
  ["buddy", "3,000", "Developers using FirstIssue.dev"],
  ["cabin", "30", "Community projects submitted"],
  ["balloon", "100", "PRs merged by new users"],
];

function CommunityImpact() {
  return (
    <section className="community-impact" aria-label="FirstIssue.dev community milestones">
      <div className="valley-wrap">
        <dl>
          {milestones.map(([sprite, value, label]) => (
            <div key={label}>
              <dt><Pixel name={sprite} />{label}</dt>
              <dd>{value}<span>+</span></dd>
            </div>
          ))}
        </dl>
        <p>
          <svg aria-hidden="true" width="20" height="20" viewBox="0 0 16 16" shapeRendering="crispEdges">
            <path fill="currentColor" d="M7 15V9H4V8H2V6H1V3h4v1h2v2h1V4h2V2h2V1h4v4h-1v2h-2v1H9v7z" />
            <path fill="#80c858" d="M2 4h3v1h1v1h1v2H6V7H4V6H2zm8 2V5h1V4h2V2h2v2h-1v1h-2v1z" />
          </svg>
          And still counting
        </p>
      </div>
    </section>
  );
}

const LandingPage = () => {
  const { user } = useAuth();
  const badges = useRef(null);
  const showBadges = useInView(badges, { once: true });
  // Keep the form mounted after its first open so a draft survives closing.
  const [addProjectOpen, setAddProjectOpen] = useState(null);

  return (
    <main className="min-h-screen bg-paper text-ink overflow-x-hidden">
      <ValleyHero />
      <CommunityImpact />
      <FeaturedIssues />
      {/* Trusted By Marquee */}
      <TrustedByMarquee />

      <TimelineFeatures />

      {/* Contribution Kit Deep Dive */}
      <ContributionKitShowcase />
      <section className="valley-wrap my-16 flex flex-col sm:flex-row gap-7 items-center bg-tint rounded-3xl p-8 sm:p-12">
        <div className="shrink-0"><Companion /></div>
        <div className="flex-1">
          <h2 className="text-3xl sm:text-4xl font-bold">Meet FirstMate</h2>
          <p className="text-subtle mt-3 max-w-xl">Ask how to set up a project, understand a failing test, or work through a merge conflict.</p>
        </div>
        <Link className="valley-button" to="/firstmate">Ask FirstMate <ArrowRight size={18} /></Link>
      </section>
      {/* Interactive Community Contribution Tree */}
      <div id="user-count-section">
        <ContributionTree />
      </div>

      <section className="py-14 px-4 sm:px-6 lg:px-8 border-t border-hairline bg-paper">
        <div className="max-w-[1240px] mx-auto grid grid-cols-1 lg:grid-cols-2 gap-8 items-center">
          <div className="space-y-3">
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-ink">
              Celebrate your first merge.
            </h2>
            <p className="text-sm text-subtle max-w-[55ch] leading-relaxed">
              Earn badges as you contribute to open source. Save your favorites as images or add them to your GitHub profile README.
            </p>
            <Link to="/badges" className="inline-flex items-center gap-2 text-sm font-medium text-action hover:underline">
              Explore all {ALL_BADGES.length} badges <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
          <div ref={badges} className="featured-badges flex flex-wrap sm:flex-nowrap justify-center items-end gap-3"
            data-visible={showBadges}>
            {FEATURED_BADGES.map((badge, index) => (
              <Link key={badge.id} to={`/badges/${badge.id}`}
                style={{ animationDelay: index * 180 + "ms" }}
                className="group w-[30%] flex flex-col items-center gap-2 text-center text-xs text-subtle hover:text-action">
                <img src={badge.image} alt="" width="136" height="136" loading="lazy"
                  className="motion-safe:transition-transform motion-safe:group-hover:-translate-y-1" />
                {badge.name}
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Maintainer & Community Project Submission */}
      <section className="py-16 px-4 sm:px-6 lg:px-8 border-t border-hairline bg-paper">
        <div className="max-w-[1240px] mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-6 space-y-4">
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-ink text-balance">
              Open your repository to first-time contributors.
            </h2>
            <p className="text-sm sm:text-base text-subtle max-w-[56ch] leading-relaxed text-pretty">
              Startup teams, maintainers, and students can list active open-source projects on FirstIssue.dev so contributors find your starter issues with setup steps, health signals, and zero spam.
            </p>
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => setAddProjectOpen(true)}
                className="px-5 py-3 bg-action hover:bg-action-hover text-on-action text-sm font-semibold rounded-[10px] transition-colors inline-flex items-center justify-center gap-2 min-h-[44px] cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Add Your Project</span>
              </button>
              <Link
                to="/explore?tab=community"
                className="px-5 py-3 bg-surface hover:bg-wash border border-line hover:border-edge text-ink text-sm font-medium rounded-[10px] transition-colors inline-flex items-center justify-center gap-2 min-h-[44px]"
              >
                <span>Browse Community Repos</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>

          <div className="lg:col-span-6 divide-y border-y border-line divide-line">
            <div className="p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2.5">
                  <span className="font-mono text-xs px-2 py-0.5 rounded-[10px] bg-positive/10 text-positive border border-positive/30">
                    AUTO-CHECKED
                  </span>
                  <h3 className="text-sm font-semibold text-ink">
                    Instant In-App Submission
                  </h3>
                </div>
                <p className="text-xs text-subtle leading-relaxed max-w-[52ch]">
                  Paste your GitHub repository URL. We verify OSI license, recent commits (≤6 mo), CONTRIBUTING.md, and ≥3 open beginner issues live via GitHub API.
                </p>
              </div>
              <span className="font-mono text-xs text-muted tabular-nums shrink-0">
                ~10 sec
              </span>
            </div>

            <div className="p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2.5">
                  <span className="font-mono text-xs px-2 py-0.5 rounded-[10px] bg-action/10 text-action border border-action/30">
                    PR REGISTRY
                  </span>
                  <h3 className="text-sm font-semibold text-ink">
                    Submit via GitHub Pull Request
                  </h3>
                </div>
                <p className="text-xs text-subtle leading-relaxed max-w-[52ch]">
                  Add your repo to <code className="font-mono text-ink">data/community-projects.json</code> with our PR checklist—great for earning a merged OSS contribution too.
                </p>
              </div>
              <span className="font-mono text-xs text-muted shrink-0">
                Git PR
              </span>
            </div>
          </div>
        </div>
      </section>

      <section className="valley-wrap py-16">
        <h2 className="text-3xl sm:text-4xl font-bold mb-6">Frequently asked questions</h2>
        <details className="py-5 border-t border-line">
          <summary className="text-lg font-semibold">How do I find my first open source issue?</summary>
          <p className="text-subtle leading-relaxed mt-3 max-w-3xl">Sign in with GitHub on FirstIssue.dev, open Explore or AI Smart Match, confirm your stack and work goal, and pick an unclaimed issue with a strong Repo Health score. Open its Contribution Kit for exact setup commands and likely files to edit.</p>
        </details>
        <details className="py-5 border-t border-line">
          <summary className="text-lg font-semibold">What is AI Smart Match on FirstIssue.dev?</summary>
          <p className="text-subtle leading-relaxed mt-3 max-w-3xl">Smart Match scans your public GitHub repositories and manifests, lets you confirm your top 1-3 technologies, desired work type (bug fixes, UI/frontend, docs, tests, or small features), time budget, and fast-merging maintainer preference, then ranks active issues with personalized AI explanations.</p>
        </details>
        <details className="py-5 border-t border-line">
          <summary className="text-lg font-semibold">Can open-source maintainers submit their own projects?</summary>
          <p className="text-subtle leading-relaxed mt-3 max-w-3xl">Yes. Maintainers can submit their GitHub repository via 'Add your project'. Approved Community Projects are automatically indexed so their beginner-friendly issues appear in Explore and Smart Match.</p>
        </details>
        <details className="py-5 border-t border-line">
          <summary className="text-lg font-semibold">Is FirstIssue.dev free to use?</summary>
          <p className="text-subtle leading-relaxed mt-3 max-w-3xl">Core issue discovery, Community Projects, GitHub contribution tracking, 20 contribution badges, Proof of Work, live Projects showcase, and public profiles are free ($0 forever). An optional $9/mo Supporter plan unlocks the full 20-issue Smart Match queue, unlimited Contribution Kits, Pre-Submit diff review, and unlimited FirstMate AI.</p>
        </details>
      </section>
      {/* Final Conversion CTA */}
      <section className="py-20 px-4 sm:px-6 lg:px-8 border-t border-hairline bg-paper">
        <div className="max-w-6xl mx-auto bg-surface border border-line rounded-[10px] p-7 sm:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 space-y-5">
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-ink text-balance">
              Open your first verified pull request this week.
            </h2>
            <p className="text-sm sm:text-base text-subtle max-w-[58ch] leading-relaxed text-pretty">
              Core issue discovery, bookmarking, status tracking, and GitHub-verified PR cards stay $0.
            </p>

            <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center pt-1">
              <Link
                to={user ? "/explore" : "/login"}
                className="px-6 py-3 bg-action hover:bg-action-hover text-on-action rounded-[10px] font-semibold text-sm transition-colors inline-flex items-center justify-center gap-2 min-h-[44px]"
              >
                <span>{user ? "Open Workspace" : "Sign in with GitHub"}</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>

          <div className="lg:col-span-5 border-t lg:border-t-0 lg:border-l border-hairline pt-6 lg:pt-0 lg:pl-8 font-mono text-xs space-y-3 text-subtle">
            <div className="flex items-start justify-between gap-4 pb-2.5 border-b border-hairline">
              <span className="text-muted">1. Pick ticket</span>
              <span className="text-ink text-right">
                Filter unclaimed starter issues
              </span>
            </div>
            <div className="flex items-start justify-between gap-4 pb-2.5 border-b border-hairline">
              <span className="text-muted">2. Local kit</span>
              <span className="text-action text-right">
                Copy setup &amp; candidate files
              </span>
            </div>
            <div className="flex items-start justify-between gap-4">
              <span className="text-muted">3. Ship &amp; prove</span>
              <span className="text-positive text-right">
                Sync merged PR digest
              </span>
            </div>
          </div>
        </div>
      </section>

      {addProjectOpen !== null && (
        <Suspense fallback={<span role="status">Loading project form…</span>}>
          <AddProjectModal
            isOpen={addProjectOpen}
            onClose={() => setAddProjectOpen(false)}
            user={user}
          />
        </Suspense>
      )}
    </main>
  );
};

export default LandingPage;
