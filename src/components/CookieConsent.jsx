import React, { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { X, ShieldCheck } from "lucide-react";

const CookieConsent = () => {
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    const consent = localStorage.getItem("cookie-consent");
    if (!consent) {
      const timer = setTimeout(() => {
        setIsVisible(true);
      }, 1500);
      return () => clearTimeout(timer);
    }
  }, []);

  const handleAccept = () => {
    localStorage.setItem("cookie-consent", "accepted");
    localStorage.setItem("performance-consent", "v1");
    window.dispatchEvent(new Event("firstissue:metrics-opt-in"));
    setIsVisible(false);
  };

  const handleDecline = () => {
    localStorage.setItem("cookie-consent", "declined");
    localStorage.removeItem("performance-consent");
    setIsVisible(false);
  };

  if (!isVisible) return null;

  return (
    <div
      role="region"
      aria-label="Cookie preferences"
      className="fixed bottom-[max(1rem,env(safe-area-inset-bottom))] left-4 right-4 sm:left-auto sm:right-6 sm:max-w-md z-[90] animate-in-pop"
    >
      <div className="relative bg-tint border border-line rounded-[10px] p-5 shadow-2xl max-h-[calc(100dvh-1rem-max(1rem,env(safe-area-inset-bottom)))] overflow-y-auto">
        <button
          type="button"
          onClick={() => setIsVisible(false)}
          aria-label="Close cookie banner"
          className="absolute top-3.5 right-3.5 p-1.5 text-muted hover:text-ink hover:bg-wash rounded-[10px] transition-colors"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="pr-7 space-y-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-ink">
            <ShieldCheck className="w-4 h-4 text-action shrink-0" />
            <span>Session &amp; preferences cookies</span>
          </div>
          <p className="text-xs text-subtle leading-relaxed">
            We save your session and filters locally. Accept to share optional page timings and error counts. Read our{" "}
            <Link
              to="/privacy"
              className="text-action hover:text-action-hover underline underline-offset-4 transition-colors"
            >
              Privacy Policy
            </Link>
            .
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 mt-4">
          <button
            type="button"
            onClick={handleDecline}
            className="flex-1 px-3.5 py-2 rounded-[10px] bg-surface border border-line hover:border-edge text-subtle hover:text-ink text-xs font-medium transition-colors"
          >
            Essential only
          </button>
          <button
            type="button"
            onClick={handleAccept}
            className="flex-1 px-4 py-2 rounded-[10px] bg-action hover:bg-action-hover text-on-action text-xs font-semibold transition-colors"
          >
            Accept
          </button>
        </div>
      </div>
    </div>
  );
};

export default CookieConsent;
