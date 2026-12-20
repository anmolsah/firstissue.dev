/**
 * Analytics Event Tracker
 *
 * Fires custom events to Umami (already loaded in index.html) and
 * optionally logs them to Supabase for first-party analytics ownership.
 *
 * Uses the global `window.umami.track()` API.
 * @see https://umami.is/docs/tracker-functions
 *
 * @module utils/analytics
 */

import { supabase } from '../lib/supabase';

/**
 * Track an issue discovery or outbound click.
 *
 * - Fires a custom Umami event named "issue_click"
 * - Inserts a row into the Supabase `issue_click_events` table (including `user_id` when signed in)
 *
 * Both destinations are fire-and-forget — errors are silently caught
 * so tracking never blocks or breaks user navigation.
 *
 * @param {object} data
 * @param {string} data.issueUrl - The raw GitHub issue URL (without UTM)
 * @param {string} data.source  - Feature surface: 'seo' | 'explore' | 'smart_match' | 'bookmarks' | 'status'
 * @param {string} data.repo    - Repository name (e.g. 'facebook/react')
 * @param {string} data.action  - Click action: 'title_click' | 'view_issue' | 'external_link' | 'repo_link'
 * @param {string} [data.userId] - Optional authenticated user ID (auto-resolved from session if omitted)
 */
export function trackIssueClick({ issueUrl, source, repo, action, userId }) {
  const eventData = {
    url: issueUrl,
    source,
    repo: repo || 'unknown',
    action: action || 'click',
  };

  // ── Umami custom event ──
  try {
    if (typeof window !== 'undefined' && window.umami) {
      window.umami.track('issue_click', eventData);
    }
  } catch {
    // Silently ignore — analytics should never break the app
  }

  // ── Supabase event log (fire-and-forget) ──
  (async () => {
    try {
      let resolvedUserId = userId || null;
      if (!resolvedUserId) {
        const { data: sessionData } = await supabase.auth.getSession();
        resolvedUserId = sessionData?.session?.user?.id || null;
      }

      const payload = {
        issue_url: issueUrl,
        source,
        repo: repo || 'unknown',
        action: action || 'click',
        ...(resolvedUserId ? { user_id: resolvedUserId } : {}),
      };

      const { error } = await supabase.from('issue_click_events').insert(payload);
      if (error && import.meta.env.DEV) {
        console.warn('[analytics] Supabase insert failed:', error.message);
      }
    } catch {
      // Silently ignore
    }
  })();
}

/**
 * Track a Smart Match funnel event (matches_shown, kit_opened, issue_dismissed, preferences_saved).
 * Fires an Umami event and inserts into `public.smart_match_events` fire-and-forget.
 */
export function trackSmartMatchEvent({
  eventType,
  runId = null,
  issueUrl = null,
  repo = null,
  metadata = {},
  userId = null,
}) {
  if (!eventType) return;

  try {
    if (typeof window !== 'undefined' && window.umami) {
      window.umami.track(`smart_match_${eventType}`, {
        runId: runId || undefined,
        repo: repo || undefined,
        ...metadata,
      });
    }
  } catch {
    // Silently ignore
  }

  (async () => {
    try {
      let resolvedUserId = userId || null;
      if (!resolvedUserId) {
        const { data: sessionData } = await supabase.auth.getSession();
        resolvedUserId = sessionData?.session?.user?.id || null;
      }
      if (!resolvedUserId) return;

      const { error } = await supabase.from('smart_match_events').insert({
        user_id: resolvedUserId,
        run_id: runId || null,
        event_type: eventType,
        issue_url: issueUrl || null,
        repo: repo || null,
        metadata: metadata && typeof metadata === 'object' ? metadata : {},
      });
      if (error && import.meta.env.DEV) {
        console.warn('[analytics] smart_match_events insert skipped:', error.message);
      }
    } catch {
      // Tolerate pre-migration environments cleanly
    }
  })();
}
