import { Panorama } from "../components/Valley";
import React, { useState, useEffect } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import { useSupporter } from "../contexts/SupporterContext";
import { supabase } from "../lib/supabase";
import {
  Crown,
  Check,
  ArrowRight,
  Bot,
  Brain,
  ShieldCheck,
  ChevronDown,
  Github,
  Twitter,
  Mail,
  Loader2,
  Star,
  Code2,
  Lock,
  AlertCircle,
  CheckCircle,
  Wrench,
} from "lucide-react";
import toast from "react-hot-toast";
import {
  FREE_ATTESTATION_LIMIT,
  FREE_DAILY_COPILOT_MESSAGES,
  FREE_MONTHLY_KITS,
  FREE_SMART_MATCH_RUNS,
} from "../lib/limits";

const SupportPage = () => {
  const { user } = useAuth();
  const { isSupporter, supporterData, loading: supporterLoading, refreshStatus } = useSupporter();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [openFaq, setOpenFaq] = useState(0);

  // A checkout redirect alone is not evidence of an active subscription.
  const [activationRetry, setActivationRetry] = useState(0);
  const [checking, setChecking] = useState(false);
  const awaitingActivation = searchParams.get("success") === "true" && !!user && !isSupporter;
  useEffect(() => {
    if (isSupporter && searchParams.get("success") === "true") {
      toast.success("Welcome, Supporter. Your benefits are now active.", { id: "supporter-active" });
      setChecking(false);
    }
    if (!awaitingActivation || supporterLoading) return;
    let stopped = false;
    let timer;
    let attempts = 0;
    setChecking(true);
    const poll = async () => {
      await refreshStatus().catch(() => {});
      if (stopped) return;
      if (++attempts < 8) timer = setTimeout(poll, 1500);
      else setChecking(false);
    };
    poll();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [awaitingActivation, isSupporter, searchParams, supporterLoading, refreshStatus, activationRetry]);

  const handleCheckout = async () => {
    if (!user) {
      navigate("/login");
      return;
    }

    setCheckoutLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke("create-checkout", {
        body: {
          returnUrl: window.location.origin + "/support?success=true",
        },
      });

      if (error) throw error;

      if (data?.checkoutUrl) {
        window.location.href = data.checkoutUrl;
      } else {
        throw new Error(data?.error || "Failed to create checkout session");
      }
    } catch (error) {
      console.error("Checkout error:", error);
      toast.error("Something went wrong. Please try again.");
    } finally {
      setCheckoutLoading(false);
    }
  };

  const features = [
    {
      icon: Brain,
      title: "AI Smart Matching",
      description:
        "Analyzes your GitHub repositories and public activity to score and surface open-source issues matched to your actual stack.",
      accent: "var(--accent)",
    },
    {
      icon: Wrench,
      title: "Unlimited Contribution Kits & Diff Review",
      description: `Core accounts include ${FREE_MONTHLY_KITS} Contribution Kit${FREE_MONTHLY_KITS === 1 ? "" : "s"} per month. Supporters generate unlimited repo setup kits and run pre-submit AI diff reviews before opening a PR.`,
      accent: "var(--status-review)",
      badge: "INCLUDED",
    },
    {
      icon: ShieldCheck,
      title: "Unlimited Proof of Work",
      description:
        "Verify merged pull requests against GitHub APIs and generate unlimited SHA-256 attested cards on your public developer profile.",
      accent: "var(--status-ready)",
    },
    {
      icon: Bot,
      title: "Unlimited FirstMate Copilot",
      description: `Core accounts include ${FREE_DAILY_COPILOT_MESSAGES} FirstMate messages per day. Supporters ask unlimited questions on git workflows, failing tests, and PR reviews.`,
      accent: "var(--text-secondary)",
    },
  ];

  const faqs = [
    {
      q: "What benefits do I get as a Supporter?",
      a: `Unlimited AI Smart Match runs (Core accounts include ${FREE_SMART_MATCH_RUNS} free full matches), unlimited AI Contribution Kits and pre-submit PR diff reviews (Core accounts include ${FREE_MONTHLY_KITS} kit${FREE_MONTHLY_KITS === 1 ? "" : "s"} per month), unlimited FirstMate AI Copilot chat (Core accounts receive ${FREE_DAILY_COPILOT_MESSAGES} messages per day), and no ${FREE_ATTESTATION_LIMIT}-card limit on verified Proof of Work pull request attestations.`,
    },
    {
      q: "How does Proof of Work verify pull requests?",
      a: "When you verify a merged GitHub pull request, we fetch the PR diff stats and merge metadata directly via the GitHub API, score impact, and record a deterministic SHA-256 attestation digest in PostgreSQL alongside your exportable PNG and PDF dossier.",
    },
    {
      q: "What is included in the $0 Core tier?",
      a: `Core accounts can browse curated beginner-friendly issues, run ${FREE_SMART_MATCH_RUNS} full AI Smart Matches, generate ${FREE_MONTHLY_KITS} AI Contribution Kit${FREE_MONTHLY_KITS === 1 ? "" : "s"} per month, bookmark and track PR statuses, verify up to ${FREE_ATTESTATION_LIMIT} Proof of Work credentials, and send ${FREE_DAILY_COPILOT_MESSAGES} FirstMate messages per day (resetting at midnight UTC).`,
    },
    {
      q: "Can I cancel my subscription anytime?",
      a: "Yes. You can cancel in one click from your billing portal. Your Supporter access remains active until the end of the current monthly billing period.",
    },
    {
      q: "How are payments processed?",
      a: "Checkout and subscriptions are processed securely through Dodo Payments, supporting major debit and credit cards worldwide. Payment credentials are never stored on FirstIssue.dev servers.",
    },
  ];

  const comparisonRows = [
    { feature: "Curated issue dispatch queue", free: "Yes", supporter: "Yes" },
    { feature: "PR status & contribution tracker", free: "Yes", supporter: "Yes" },
    { feature: "AI Contribution Kits", free: `${FREE_MONTHLY_KITS}/month`, supporter: "Unlimited" },
    { feature: "Pre-submit PR diff review", free: "No", supporter: "Yes" },
    { feature: "Verified Proof of Work limit", free: `Up to ${FREE_ATTESTATION_LIMIT}`, supporter: "Unlimited" },
    { feature: "FirstMate AI Copilot allowance", free: `${FREE_DAILY_COPILOT_MESSAGES}/day`, supporter: "Unlimited" },
    { feature: "AI Smart Matching by repo history", free: `${FREE_SMART_MATCH_RUNS} free full matches`, supporter: "Unlimited" },
    { feature: "Tech stack & language fit scoring", free: `${FREE_SMART_MATCH_RUNS} free full matches`, supporter: "Unlimited" },
    { feature: "Supporter badge on public profile", free: "No", supporter: "Yes" },
    { feature: "Direct maintainer priority support", free: "No", supporter: "Yes" },
  ];

  return (
    <main className="min-h-screen bg-paper text-ink pt-[96px] pb-20">
      {/* Hero Section */}
      <section className="valley-wrap pb-12">
        <Panorama kind="heart" cls="feature">
          <span className="text-action font-mono text-xs tracking-widest uppercase">For individuals</span>
          <h1 className="mt-4">Help keep FirstIssue free for everyone.</h1>
          <p>Support the tools behind your first pull request and get more room to use them.</p>
          <a className="valley-button mt-6" href="#plans">Compare plans ↓</a>
        </Panorama>
        <h2 className="text-3xl sm:text-4xl font-bold mt-12 mb-6" id="plans">Choose your plan</h2>
        <div className="grid md:grid-cols-2 gap-5">
          <div className="issue-tile p-7 flex flex-col items-start gap-4">
            <h3 className="font-bold text-xl">Core</h3>
            <p><strong className="text-4xl">$0</strong> / month</p>
            <p className="text-subtle">Discover issues, save projects and track your contributions.</p>
            <ul className="space-y-2 list-disc pl-4 marker:text-action text-sm mb-3">
              <li>{FREE_SMART_MATCH_RUNS} full Smart Matches</li>
              <li>{FREE_MONTHLY_KITS} Contribution Kits per month</li>
              <li>{FREE_DAILY_COPILOT_MESSAGES} FirstMate messages per day</li>
            </ul>
            <button className="valley-button secondary mt-auto" onClick={()=>navigate("/explore")}>Explore issues <ArrowRight size={17}/></button>
          </div>
          <div className="rounded-2xl border border-action bg-action/5 p-7 flex flex-col items-start gap-4">
            <h3 className="font-bold text-xl">Supporter</h3>
            <p><strong className="text-4xl">$9</strong> / month</p>
            <p className="text-subtle">For developers who want more guidance.</p>
            <ul className="space-y-2 list-disc pl-4 marker:text-action text-sm mb-3">
              <li>Unlimited Smart Match and Contribution Kits</li>
              <li>Pre-submit diff reviews</li>
              <li>Unlimited FirstMate messages</li>
            </ul>
          {awaitingActivation ? (
            <div role="status" className="text-sm space-y-3">
              {checking ? "Checking your Supporter access…" : (
                <>
                  <p>We haven’t confirmed your subscription yet. If you’ve paid, please don’t pay again.</p>
                  <button type="button" className="valley-button" onClick={() => setActivationRetry(n => n + 1)}>
                    Check again
                  </button>
                  <a className="block underline" href="mailto:founder@firstissue.dev?subject=Supporter%20activation">Contact support</a>
                </>
              )}
            </div>
          ) : isSupporter ? (
            <div className="inline-flex flex-col items-center gap-4 bg-surface border border-line rounded-[10px] p-6 max-w-md w-full">
              {supporterData?.status === "cancelled" ? (
                <>
                  <div className="flex items-center gap-2 text-warning text-xs font-semibold font-mono uppercase tracking-wider">
                    <AlertCircle className="w-4 h-4" />
                    <span>Subscription Ending</span>
                  </div>
                  {supporterData?.expires_at && (
                    <p className="text-xs text-subtle font-mono tabular-nums">
                      Access remains active until{" "}
                      {new Date(supporterData.expires_at).toLocaleDateString(undefined, {
                        year: "numeric",
                        month: "short",
                        day: "numeric",
                      })}
                    </p>
                  )}
                </>
              ) : (
                <div className="flex items-center gap-2 text-positive text-xs font-semibold font-mono uppercase tracking-wider">
                  <ShieldCheck className="w-4 h-4" />
                  <span>Active Supporter Subscription</span>
                </div>
              )}
              <button
                type="button"
                onClick={() => navigate("/explore")}
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-action hover:bg-action-hover text-on-action rounded-[10px] text-sm font-semibold transition-colors cursor-pointer"
              >
                <span>Open Smart Match Workspace</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-3">
              <button
                type="button"
                onClick={handleCheckout}
                disabled={checkoutLoading}
                className="inline-flex items-center justify-center gap-2.5 px-6 py-3 bg-action hover:bg-action-hover text-on-action rounded-[10px] font-semibold text-sm transition-colors disabled:opacity-40 disabled:pointer-events-none cursor-pointer min-h-[44px]"
              >
                {checkoutLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Crown className="w-4 h-4" />
                )}
                <span className="tabular-nums">
                  {checkoutLoading ? "Preparing checkout..." : "Become a Supporter — $9/mo"}
                </span>
                {!checkoutLoading && <ArrowRight className="w-4 h-4" />}
              </button>
              <p className="text-xs text-muted font-mono">
                $0 Core plan remains free · Cancel anytime in 1 click
              </p>
            </div>
          )}
          </div>
        </div>
        <div className="flex flex-wrap gap-x-5 gap-y-2 mt-6 font-semibold text-action">
          <a href="#comparison">Full plan comparison ↓</a>
          <a href="/sponsorship">Sponsorship for organizations →</a>
        </div>
      </section>

      {/* Capabilities Grid */}
      <section className="py-12 px-4 sm:px-6 lg:px-8 border-t border-hairline">
        <div className="max-w-6xl mx-auto">
          <div className="mb-8 flex flex-col sm:flex-row sm:items-end justify-between gap-2">
            <div>
              <h2 className="text-2xl font-semibold tracking-tight text-ink text-balance">
                Built for shipping production PRs
              </h2>
            </div>
            <p className="text-sm text-subtle text-pretty">
              Four capabilities that close the gap between issue discovery and proof of merge.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {features.map((feature, i) => (
              <div
                key={i}
                className="bg-surface border border-line hover:border-edge rounded-[10px] p-5 transition-colors flex items-start gap-4"
              >
                <div className="w-9 h-9 rounded-[10px] bg-well flex items-center justify-center shrink-0">
                  <feature.icon className="w-5 h-5" style={{ color: feature.accent }} />
                </div>

                <div className="space-y-1.5 flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="text-ink font-semibold text-sm">{feature.title}</h3>
                    {feature.badge && (
                      <span className="text-xs px-1.5 py-0.5 rounded-[10px] border border-positive/30 bg-positive/10 text-positive font-mono font-medium uppercase tracking-wider">
                        {feature.badge}
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-subtle leading-relaxed text-pretty">{feature.description}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Proof of Work Spotlight */}
      <section className="py-12 px-4 sm:px-6 lg:px-8 border-t border-hairline">
        <div className="max-w-5xl mx-auto">
          <div className="grid grid-cols-1 lg:grid-cols-5 gap-8 items-center">
            <div className="lg:col-span-3 space-y-5">
              <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-ink leading-tight text-balance">
                Replace resume bullets with{" "}
                <span className="text-action">verified merge records</span>
              </h2>

              <p className="text-sm sm:text-base text-subtle max-w-[60ch] leading-relaxed text-pretty">
                Verify any merged GitHub pull request to generate a deterministic SHA-256 attestation record and exportable engineering dossier backed by GitHub PR metadata and PostgreSQL verification timestamps.
              </p>

              <ul className="space-y-2.5">
                {[
                  "Verify merged GitHub PRs with live diff stats and repository stars",
                  "SHA-256 attestation digest and impact breakdown per pull request",
                  "Shareable public profile and downloadable PDF résumé",
                  `Core tier: up to ${FREE_ATTESTATION_LIMIT} PRs · Supporter tier: unlimited PRs`,
                ].map((text, i) => (
                  <li key={i} className="flex items-start gap-2.5 text-sm text-ink">
                    <Check className="w-4 h-4 text-positive shrink-0 mt-0.5" />
                    <span className="text-subtle">{text}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Clean Specimen Card mirroring MetalCard */}
            <div className="lg:col-span-2 flex justify-center">
              <div className="w-full max-w-[276px] rounded-[10px] overflow-hidden border border-warning/45 bg-tint">
                <div className="h-[2px] w-full bg-warning" aria-hidden="true" />
                <div className="p-5 flex flex-col gap-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <Code2 className="w-4 h-4 text-action shrink-0" />
                      <span className="text-xs font-mono font-medium text-ink truncate">
                        anmolsah/firstissue.dev
                      </span>
                      <CheckCircle className="w-3.5 h-3.5 text-positive shrink-0" />
                    </div>
                  </div>

                  <div>
                    <h3 className="font-semibold text-sm leading-snug text-ink mb-3">
                      <span className="text-muted font-mono mr-1.5 tabular-nums">#128</span>
                      feat: implement OAuth session validation and diff scoring
                    </h3>

                    <div className="flex items-center justify-between mb-1.5">
                      <span className="text-xs font-mono uppercase tracking-wider text-muted flex items-center gap-1">
                        <Star className="w-3 h-3 text-warning" fill="currentColor" />
                        Impact
                      </span>
                      <span className="text-xs font-semibold font-mono tabular-nums text-warning">
                        98<span className="text-muted">/100</span>
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-[5px] bg-well overflow-hidden">
                      <div className="h-full bg-warning" style={{ width: "98%" }} />
                    </div>
                  </div>

                  <div className="pt-3 border-t border-hairline bg-well -mx-5 -mb-5 px-5 py-3 flex flex-col gap-0.5">
                    <span className="text-xs font-mono text-muted uppercase tracking-wider">
                      Attestation SHA-256
                    </span>
                    <span className="text-xs font-mono text-ink flex items-center gap-1.5 tabular-nums">
                      <Github className="w-3.5 h-3.5 text-muted" />
                      sha256:8f2a99...c4d1
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Plan Comparison Table */}
      <section id="comparison" className="py-12 px-4 sm:px-6 lg:px-8">
        <div className="max-w-4xl mx-auto">
          <h2 className="text-2xl font-semibold tracking-tight text-ink text-center mb-6">
            Core ($0) vs Supporter ($9/mo)
          </h2>

          <div className="bg-surface border border-line rounded-[10px] overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-hairline bg-well">
                  <th className="p-4 text-xs font-mono uppercase tracking-wider text-muted">
                    Capability
                  </th>
                  <th className="p-4 text-xs font-mono uppercase tracking-wider text-muted text-center w-32 tabular-nums">
                    Core ($0)
                  </th>
                  <th className="p-4 text-xs font-mono uppercase tracking-wider text-action text-center bg-tint w-40 tabular-nums">
                    Supporter ($9/mo)
                  </th>
                </tr>
              </thead>
              <tbody>
                {comparisonRows.map((row, i) => (
                  <tr key={i} className="border-b border-hairline last:border-b-0">
                    <td className="p-3.5 text-sm text-ink font-medium">{row.feature}</td>
                    <td className="p-3.5 text-xs text-center">
                      {row.free === "Yes" ? (
                        <Check className="w-4 h-4 text-subtle mx-auto" aria-label="Included" />
                      ) : row.free === "No" ? (
                        <Lock className="w-3.5 h-3.5 text-muted mx-auto" aria-label="Not included" />
                      ) : (
                        <span className="text-xs px-2 py-0.5 rounded-[10px] border border-line text-subtle font-mono tabular-nums inline-block bg-well">
                          {row.free}
                        </span>
                      )}
                    </td>
                    <td className="p-3.5 text-xs text-center bg-tint">
                      {row.supporter === "Yes" ? (
                        <Check className="w-4 h-4 text-action mx-auto" aria-label="Included" />
                      ) : row.supporter === "Unlimited" ? (
                        <span className="text-xs px-2 py-0.5 rounded-[10px] border border-action/40 text-action font-semibold font-mono inline-block bg-well">
                          {row.supporter}
                        </span>
                      ) : (
                        <span className="text-ink font-semibold font-mono text-xs tabular-nums">
                          {row.supporter}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Frequently Asked Questions */}
      <section className="py-12 px-4 sm:px-6 lg:px-8">
        <div className="max-w-3xl mx-auto">
          <h2 className="text-2xl font-semibold tracking-tight text-ink text-center mb-6">
            Frequently Asked Questions
          </h2>

          <div className="space-y-3">
            {faqs.map((faq, i) => {
              const isOpen = openFaq === i;
              const panelId = `support-faq-panel-${i}`;
              return (
                <div
                  key={i}
                  className="bg-surface border border-line rounded-[10px] overflow-hidden"
                >
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    aria-controls={panelId}
                    onClick={() => setOpenFaq(isOpen ? null : i)}
                    className="w-full flex items-center justify-between p-4 text-left cursor-pointer hover:bg-tint transition-colors min-h-[44px]"
                  >
                    <span className="text-sm font-medium text-ink pr-4">{faq.q}</span>
                    <span
                      className={`p-1 rounded-[10px] bg-well border border-hairline text-subtle transition-transform duration-200 shrink-0 ${
                        isOpen ? "rotate-180" : ""
                      }`}
                    >
                      <ChevronDown className="w-4 h-4" />
                    </span>
                  </button>
                  {isOpen && (
                    <div id={panelId} className="px-4 pb-4 pt-3 border-t border-hairline">
                      <p className="text-sm text-subtle leading-relaxed max-w-[52ch] text-pretty">{faq.a}</p>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Non-monetary community support */}
      <section className="py-10 px-4 sm:px-6 lg:px-8 border-t border-hairline">
        <div className="max-w-4xl mx-auto space-y-6">
          <div className="text-center">
            <h2 className="text-xl font-semibold tracking-tight text-ink mb-1 text-balance">
              Other ways to help
            </h2>
            <p className="text-sm text-subtle">
              Support the open-source community without spending a cent.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <a
              href="https://github.com/anmolsah/firstissue.dev"
              target="_blank"
              rel="noopener noreferrer"
              className="p-5 bg-surface border border-line hover:border-action/60 rounded-[10px] transition-colors flex flex-col text-left"
            >
              <div className="flex items-center gap-2.5 mb-1.5">
                <Github className="w-4 h-4 text-ink shrink-0" />
                <h3 className="text-sm font-semibold text-ink">Star on GitHub</h3>
              </div>
              <p className="text-xs text-muted font-mono">Help maintainers discover us</p>
            </a>

            <a
              href="https://twitter.com/share?text=Check%20out%20FirstIssue.dev%20-%20a%20great%20platform%20for%20finding%20beginner-friendly%20open%20source%20issues!"
              target="_blank"
              rel="noopener noreferrer"
              className="p-5 bg-surface border border-line hover:border-action/60 rounded-[10px] transition-colors flex flex-col text-left"
            >
              <div className="flex items-center gap-2.5 mb-1.5">
                <Twitter className="w-4 h-4 text-subtle shrink-0" />
                <h3 className="text-sm font-semibold text-ink">Share on X</h3>
              </div>
              <p className="text-xs text-muted font-mono">Share with student devs</p>
            </a>

            <a
              href="mailto:annifind010@gmail.com?subject=Feedback"
              className="p-5 bg-surface border border-line hover:border-action/60 rounded-[10px] transition-colors flex flex-col text-left"
            >
              <div className="flex items-center gap-2.5 mb-1.5">
                <Mail className="w-4 h-4 text-positive shrink-0" />
                <h3 className="text-sm font-semibold text-ink">Send Feedback</h3>
              </div>
              <p className="text-xs text-muted font-mono">Report bugs or request repos</p>
            </a>
          </div>
        </div>
      </section>
    </main>
  );
};

export default SupportPage;
