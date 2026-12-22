import { Scene, ThemeToggle } from "../components/Valley";
import React, { useMemo, useState } from "react";
import { useNavigate, useLocation, Link } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import { useRateLimiter } from "../hooks/useRateLimiter";
import { Github, AlertCircle, Loader2, ShieldAlert } from "lucide-react";
import { BrandLogo } from "../components/BrandMark";
import { parseIssueTarget } from "../utils/issueDeepLink";
import {
  consumePostLoginRedirect,
  extractRepoSlugFromPath,
  isSafeInternalPath,
  peekPostLoginRedirect,
  savePostLoginRedirect,
} from "../utils/postLoginRedirect";

const LoginPage = () => {
  const { signInWithGitHub, user, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const { isRateLimited, remainingCooldown, checkRateLimit, recordAttempt } = useRateLimiter({
    maxAttempts: 3,
    windowMs: 60 * 1000,
    cooldownMs: 30 * 1000,
  });

  const targetDestination = useMemo(() => {
    const params = new URLSearchParams(location.search);
    const next = params.get("next") || "";
    if (isSafeInternalPath(next)) return next;
    return peekPostLoginRedirect() || "/explore";
  }, [location.search]);

  const targetRepoSlug = useMemo(
    () => extractRepoSlugFromPath(targetDestination),
    [targetDestination]
  );
  const issue = parseIssueTarget(targetDestination.split("?")[1]);

  React.useEffect(() => {
    if (!authLoading && user) {
      const dest = consumePostLoginRedirect() || targetDestination;
      navigate(dest, { replace: true });
    }
  }, [user, authLoading, navigate, targetDestination]);

  const handleGitHubSignIn = async () => {
    if (!checkRateLimit()) {
      setError("Too many sign-in attempts. Please wait before trying again.");
      return;
    }
    recordAttempt();
    if (targetDestination !== "/explore") {
      savePostLoginRedirect(targetDestination);
    }
    setLoading(true);
    setError("");
    try {
      const { error } = await signInWithGitHub();
      if (error) {
        setError(error.message);
        setLoading(false);
      }
    } catch (err) {
      setError(err?.message || "Failed to initiate GitHub sign-in");
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen relative isolate flex items-center justify-center bg-paper px-4 py-12">
      <Scene pause scene="land"/>
      <div className="absolute top-4 right-4 bg-surface rounded-full"><ThemeToggle/></div>
      <div className="w-full max-w-md bg-surface p-6 sm:p-9 border border-line rounded-3xl shadow-xl">
      {/* Logo */}
      <div className="text-center mb-8">
        <Link to="/" className="inline-flex items-center justify-center mb-3 hover:opacity-90 transition-opacity">
          <BrandLogo size="lg" />
        </Link>
        <h1 className="text-2xl font-bold mt-4">Sign in to FirstIssue</h1>
      </div>

      {/* Login Card */}
      <div className="w-full">
        {targetRepoSlug && (
          <div className="mb-4 px-3 py-2 rounded-[10px] bg-well border border-action/35 text-xs font-mono text-action truncate">
            {targetRepoSlug}{issue && ` #${issue.number}`}
          </div>
        )}
        <div className="mb-6">
          <h1 className="text-xl font-semibold tracking-tight text-ink mb-1 text-balance">
            Sign in with GitHub
          </h1>
          <p className="text-sm text-subtle text-pretty">
            {issue
              ? "Sign in to open this issue in FirstIssue.dev and track your contribution."
              : targetRepoSlug
              ? `Sign in with GitHub to view open issues, setup commands & Contribution Kits for ${targetRepoSlug}.`
              : "Authenticate your GitHub handle to match issues, track PR status, and verify merges."}
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-4 p-3 bg-danger/10 border border-danger/40 rounded-[10px] flex items-center gap-2.5"
          >
            <AlertCircle className="h-4 w-4 text-danger shrink-0" />
            <span className="text-danger text-xs">{error}</span>
          </div>
        )}

        {isRateLimited && (
          <div
            role="status"
            className="mb-4 p-3 bg-warning/10 border border-warning/40 rounded-[10px] flex items-center gap-2.5"
          >
            <ShieldAlert className="h-4 w-4 text-warning shrink-0" />
            <span className="text-warning text-xs tabular-nums">
              Too many attempts. Try again in {remainingCooldown}s
            </span>
          </div>
        )}

        <button
          type="button"
          onClick={handleGitHubSignIn}
          disabled={loading || isRateLimited}
          className="w-full flex items-center justify-center gap-2.5 px-4 py-2.5 bg-action hover:bg-action-hover text-on-action text-sm font-semibold rounded-[10px] transition-colors disabled:opacity-70 disabled:cursor-wait cursor-pointer min-h-[44px]"
        >
          {loading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Connecting to GitHub...</span>
            </>
          ) : isRateLimited ? (
            <>
              <ShieldAlert className="h-4 w-4" />
              <span className="tabular-nums">Wait {remainingCooldown}s...</span>
            </>
          ) : (
            <>
              <Github className="h-4 w-4" />
              <span>Continue with GitHub</span>
            </>
          )}
        </button>

        <div className="mt-5 pt-4 border-t border-hairline text-center">
          <p className="text-xs text-muted leading-relaxed">
            By continuing, you agree to our{" "}
            <Link to="/terms" className="text-subtle hover:text-ink underline transition-colors">
              Terms
            </Link>{" "}
            and{" "}
            <Link to="/privacy" className="text-subtle hover:text-ink underline transition-colors">
              Privacy Policy
            </Link>
            .
          </p>
        </div>
      </div>

      {/* Footer Links */}
      <div className="mt-8 flex items-center gap-6 text-xs font-mono text-muted">
        <Link to="/docs" className="hover:text-ink transition-colors">
          Documentation
        </Link>
      </div>
      </div>
    </main>
  );
};

export default LoginPage;
