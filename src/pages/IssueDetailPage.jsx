import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, ExternalLink, Wrench } from "lucide-react";
import AppSidebar from "../components/AppSidebar";
import MobileBottomNav from "../components/MobileBottomNav";
import ContributionKitModal from "../components/ContributionKitModal";
import { fetchExactIssue } from "../utils/issueDeepLink";
import { useAuth } from "../contexts/AuthContext";
import { getGitHubTokenForUser } from "../utils/githubTokenManager";
import { savePostLoginRedirect } from "../utils/postLoginRedirect";
import { trackIssueClick } from "../utils/analytics";
import { withUTM } from "../utils/utm";

export default function IssueDetailPage({ target, userId }) {
  const { repo, number, url } = target;
  const { signInWithGitHub } = useAuth();
  const [kitOpen, setKitOpen] = useState(false);
  const [reconnecting, setReconnecting] = useState(false);
  const [reconnectFailed, setReconnectFailed] = useState(false);
  const tracked = useRef(null);
  const { data: issue, error, isPending, refetch, isFetching } = useQuery({
    queryKey: ["issue", userId, repo, number],
    queryFn: async ({ signal }) => fetchExactIssue(target, signal, await getGitHubTokenForUser(userId)),
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  const [retryBlocked, setRetryBlocked] = useState(false);
  useEffect(() => {
    const delay = error?.retryAt - Date.now();
    if (!(delay > 0)) {
      setRetryBlocked(false);
      return;
    }
    setRetryBlocked(true);
    const timer = setTimeout(() => setRetryBlocked(false), delay);
    return () => clearTimeout(timer);
  }, [error]);

  const reconnect = async () => {
    setReconnecting(true);
    setReconnectFailed(false);
    savePostLoginRedirect(window.location.pathname + window.location.search);
    try {
      const result = await signInWithGitHub();
      if (result.error) throw result.error;
    } catch {
      setReconnectFailed(true);
      setReconnecting(false);
    }
  };

  // Only verified issue views count as discovery. Refetches and StrictMode
  // effect replays must not generate another event for the same visit.
  useEffect(() => {
    if (!issue || !userId || tracked.current === userId) return;
    tracked.current = userId;
    trackIssueClick({ issueUrl: url, source: "seo", repo, action: "view_issue", userId });
  }, [issue, userId, url, repo]);

  return (
    <div className="flex min-h-screen">
      <AppSidebar />
      <main className="min-w-0 flex-1 px-4 sm:px-8 pt-8 pb-24">
        <div className="max-w-3xl mx-auto [overflow-wrap:anywhere]">
          <Link to={"/explore?" + new URLSearchParams({ repo })}
            className="inline-flex items-center gap-2 text-sm text-[#A8ADB6] hover:text-[#DAFA9C]">
            <ArrowLeft size={16} aria-hidden /> Explore repository issues
          </Link>
          <p className="mt-8 mb-3 font-mono text-sm text-[#DAFA9C]">{repo} #{number}</p>
          {isPending && <p role="status">Loading issue…</p>}
          {!issue && !isPending && (
            <div role="alert">
              <p>{reconnectFailed ? "Could not start GitHub sign-in. Please try again."
                : error?.message || "We couldn’t load this issue. Please try again."}</p>
              <button type="button" disabled={isFetching || retryBlocked || reconnecting}
                onClick={error?.reconnect ? reconnect : () => refetch()}
                className="mt-4 text-[#DAFA9C] hover:underline disabled:opacity-60">
                {error?.reconnect ? "Reconnect GitHub" : isFetching ? "Retrying…" : "Try again"}
              </button>
            </div>
          )}
          {issue && (
            <article>
              <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight">{issue.title}</h1>
              <div className="flex flex-wrap gap-2 items-center mt-4 text-xs text-[#A8ADB6]">
                <span className="capitalize font-semibold text-[#F4F4F0]">{issue.state}</span>
                {issue.labels.map(label => (
                  <span key={label.id} className="border border-[#2B2E36] rounded px-2 py-1">{label.name}</span>
                ))}
              </div>
              <div className="my-6 flex flex-wrap gap-3 text-sm font-semibold">
                <button type="button" onClick={() => setKitOpen(true)}
                  className="inline-flex gap-2 items-center px-4 py-2 rounded bg-[#DAFA9C] text-[#0F0F0F] hover:bg-[#C7F275]">
                  <Wrench size={16} aria-hidden /> Contribution Kit
                </button>
                <a href={withUTM(url, { medium: "seo", content: "issue_detail" })}
                  target="_blank" rel="noopener noreferrer"
                  onClick={() => trackIssueClick({ issueUrl: url, source: "seo", repo, action: "external_link", userId })}
                  className="inline-flex gap-2 items-center px-4 py-2 rounded border border-[#2B2E36] hover:border-[#DAFA9C]">
                  Continue on GitHub <ExternalLink size={15} aria-hidden />
                </a>
              </div>
              <div className="whitespace-pre-wrap leading-7 bg-[#141518] border border-[#2B2E36] rounded p-5">
                {issue.body || "No description provided."}
              </div>
              {kitOpen && (
                <ContributionKitModal isOpen onClose={() => setKitOpen(false)}
                  issue={{ url, repo, title: issue.title, body: issue.body }} />
              )}
            </article>
          )}
        </div>
      </main>
      <MobileBottomNav />
    </div>
  );
}
