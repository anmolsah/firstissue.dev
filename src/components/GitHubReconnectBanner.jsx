import React, { useState, useEffect } from "react";
import { Github, X, AlertCircle, Loader2 } from "lucide-react";
import { useAuth } from "../contexts/AuthContext";
import { hasValidGitHubToken } from "../utils/githubTokenManager";

/**
 * Banner to prompt existing users to reconnect GitHub after migration
 */
const GitHubReconnectBanner = () => {
  const { user, hasProviderToken, signInWithGitHub } = useAuth();
  const userId = user?.id;
  const [showBanner, setShowBanner] = useState(false);
  const [checking, setChecking] = useState(true);
  const [dismissed, setDismissed] = useState(false);
  const [reconnecting, setReconnecting] = useState(false);
  const [reconnectError, setReconnectError] = useState(false);

  useEffect(() => {
    let active = true;
    setShowBanner(false);
    setChecking(false);
    setDismissed(false);
    if (!userId || hasProviderToken) return;
    if (sessionStorage.getItem('github-reconnect-dismissed-' + userId)) return;

    setChecking(true);
    hasValidGitHubToken(userId).then((valid) => {
      if (active && !valid) setShowBanner(true);
    }).catch(() => {
      // A temporary connection error does not establish that GitHub is disconnected.
    }).finally(() => {
      if (active) setChecking(false);
    });
    return () => { active = false; };
  }, [userId, hasProviderToken]);

  // A revoked OAuth credential can still be present in a previously valid session.
  useEffect(() => {
    if (!userId) return;
    const reconnect = () => {
      setChecking(false);
      setDismissed(false);
      setShowBanner(true);
    };
    window.addEventListener("github-reconnect-required", reconnect);
    return () => window.removeEventListener("github-reconnect-required", reconnect);
  }, [userId]);

  const handleDismiss = () => {
    setDismissed(true);
    if (user) {
      sessionStorage.setItem(`github-reconnect-dismissed-${user.id}`, "true");
    }
  };

  const handleReconnect = async () => {
    setReconnectError(false);
    setReconnecting(true);
    try {
      const { error } = await signInWithGitHub();
      if (error) {
        setReconnectError(true);
        setReconnecting(false);
      }
    } catch {
      setReconnectError(true);
      setReconnecting(false);
    }
  };

  if (!userId || checking || !showBanner || dismissed) {
    return null;
  }

  return (
    <div className="reconnect-notice bg-tint border-b border-warning/40">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div className="flex items-start sm:items-center gap-3 flex-1 min-w-0">
            <AlertCircle className="w-4 h-4 text-warning shrink-0 mt-0.5 sm:mt-0" />
            <div className="flex-1 min-w-0">
              <p className="text-[13px] text-ink font-semibold">
                Reconnect your GitHub account to sync PRs
              </p>
              <p className="text-xs text-subtle mt-0.5">
                Refresh your GitHub OAuth session so pull requests and attestations stay up to date.
              </p>
              {reconnectError && (
                <p role="alert" className="mt-2 text-xs font-medium text-ink">
                  Could not reconnect to GitHub. Please try again.
                </p>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
            <button
              type="button"
              onClick={handleReconnect}
              disabled={reconnecting}
              className="inline-flex items-center gap-2 px-3.5 py-2 bg-action hover:bg-action-hover text-on-action rounded-[10px] text-xs font-semibold transition-colors disabled:opacity-70 disabled:cursor-wait"
            >
              {reconnecting ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Connecting...</span>
                </>
              ) : (
                <>
                  <Github className="w-3.5 h-3.5" />
                  <span>Reconnect GitHub</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={handleDismiss}
              className="p-2 text-muted hover:text-ink hover:bg-wash rounded-[10px] transition-colors"
              aria-label="Dismiss reconnect banner"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default GitHubReconnectBanner;
