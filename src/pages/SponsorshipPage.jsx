import { useEffect, useRef, useState } from "react";
import {
  Mail,
  Server,
  BookOpen,
  Code,
  Cpu,
  ArrowUpRight,
  Copy,
  Check,
} from "lucide-react";
import { Link } from "react-router-dom";
import { Panorama } from "../components/Valley";

const email = "founder@firstissue.dev";
const contact = `mailto:${email}?subject=${encodeURIComponent("I'd like to sponsor FirstIssue.dev")}`;

const expenses = [
  [
    <Server size={23} />,
    "Keep the site online",
    "Help cover hosting, storage, and the daily work of keeping the issue directory up to date.",
  ],
  [
    <Cpu size={23} />,
    "Sponsor AI credits",
    "We use AI credits to run FirstMate and Smart Match. You can donate credits directly or help cover the cost of answering questions and matching contributors with issues.",
  ],
  [
    <Code size={23} />,
    "Maintain the tools",
    "Help us fix bugs and improve the tools contributors use to find issues and prepare pull requests.",
  ],
  [
    <BookOpen size={23} />,
    "Welcome new contributors",
    "Help us keep contribution guides current and answer questions from people getting started.",
  ],
];

export default function SponsorshipPage() {
  const [copyStatus, setCopyStatus] = useState("idle");
  const resetTimerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (resetTimerRef.current) {
        clearTimeout(resetTimerRef.current);
      }
    };
  }, []);

  const handleCopyEmail = async () => {
    if (resetTimerRef.current) {
      clearTimeout(resetTimerRef.current);
      resetTimerRef.current = null;
    }
    if (!navigator.clipboard?.writeText) {
      setCopyStatus("error");
      return;
    }
    try {
      await navigator.clipboard.writeText(email);
      setCopyStatus("copied");
      resetTimerRef.current = setTimeout(() => {
        setCopyStatus("idle");
        resetTimerRef.current = null;
      }, 2500);
    } catch {
      setCopyStatus("error");
    }
  };

  return (
    <main className="valley-wrap pt-28 pb-16 sm:pb-24">
      <Panorama kind="heart" cls="feature">
        <span className="text-action font-mono text-xs tracking-widest uppercase">
          Sponsor FirstIssue.dev
        </span>
        <h1 className="mt-4">Help keep FirstIssue running.</h1>
        <p>
          If you love open source, you can help someone make their first
          contribution. We welcome individuals, founders, small teams, and
          organizations of every size.
        </p>
        <a href={contact} className="valley-button mt-6">
          <Mail size={18} />
          Get in touch to sponsor
        </a>
      </Panorama>
      <section className="grid gap-8 lg:grid-cols-[2fr_3fr] lg:gap-16 py-14 sm:py-20">
        <div>
          <h2 className="text-3xl sm:text-4xl font-bold leading-tight">
            What your support makes possible
          </h2>
          <p className="mt-4 leading-relaxed text-subtle max-w-md">
            A first pull request can start with a small fix. Your support helps
            us keep issue discovery free and accessible to everyone.
          </p>
        </div>
        <ul className="divide-y divide-line">
          {expenses.map(([icon, title, description]) => (
            <li key={title} className="flex gap-4 py-6 first:pt-0 last:pb-0">
              <span aria-hidden="true" className="text-action shrink-0 mt-1">{icon}</span>
              <div>
                <h3 className="text-xl font-bold">{title}</h3>
                <p className="mt-1.5 text-subtle leading-relaxed">
                  {description}
                </p>
              </div>
            </li>
          ))}
        </ul>
      </section>
      <section className="bg-action/5 rounded-2xl p-6 sm:p-10">
        <h2 className="font-bold text-2xl sm:text-3xl">
          Every contribution helps.
        </h2>
        <p className="max-w-2xl text-subtle mt-3 leading-relaxed">
          Whether you’re sponsoring on your own or on behalf of a team, email us
          to discuss what works for you.
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <a
            className="inline-flex items-center gap-1 font-semibold text-action hover:underline"
            href={contact}
          >
            {email} <ArrowUpRight size={17} />
          </a>
          <button
            type="button"
            onClick={handleCopyEmail}
            className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-semibold text-ink hover:bg-tint transition-colors cursor-pointer"
          >
            {copyStatus === "copied" ? (
              <>
                <Check size={14} aria-hidden="true" />
                Copied
              </>
            ) : (
              <>
                <Copy size={14} aria-hidden="true" />
                Copy email
              </>
            )}
          </button>
          <span
            role="status"
            aria-live="polite"
            className={copyStatus === "error" ? "text-xs text-subtle" : "sr-only"}
          >
            {copyStatus === "copied"
              ? "Email address copied."
              : copyStatus === "error"
                ? "Clipboard access unavailable. Select the email address to copy it."
                : ""}
          </span>
        </div>
        <p className="mt-6 text-sm text-subtle">
          You can also{" "}
          <a
            className="underline text-action"
            href="https://github.com/anmolsah/firstissue.dev"
            target="_blank"
            rel="noopener noreferrer"
          >
            star the repository
          </a>{" "}
          or{" "}
          <Link to="/contribution-book" className="underline text-action">
            make your first contribution
          </Link>
          .
        </p>
      </section>
    </main>
  );
}
