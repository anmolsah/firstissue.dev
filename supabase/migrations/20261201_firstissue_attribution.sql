-- ============================================================
-- FirstIssue.dev Attribution Tracking
-- 1. Auto-populate issue_click_events.user_id via auth.uid()
-- 2. Add attribution columns to contributions & user_attestations
--    so synced/verified PRs can be matched against prior clicks
--    and bookmarks made on FirstIssue.dev.
-- ============================================================

-- 1. Default user_id on issue_click_events to the authenticated user (NULL for anon)
ALTER TABLE public.issue_click_events
  ALTER COLUMN user_id SET DEFAULT auth.uid();

CREATE INDEX IF NOT EXISTS idx_issue_click_events_user_created
  ON public.issue_click_events (user_id, created_at DESC)
  WHERE user_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_issue_click_events_user_issue_url
  ON public.issue_click_events (user_id, issue_url)
  WHERE user_id IS NOT NULL;

-- 2. Add attribution fields to contributions
ALTER TABLE public.contributions
  ADD COLUMN IF NOT EXISTS discovered_on_firstissue BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS attributed_via TEXT,
  ADD COLUMN IF NOT EXISTS discovered_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_contributions_firstissue_merged
  ON public.contributions (user_id, pr_merged_at DESC)
  WHERE discovered_on_firstissue = true AND pr_status = 'merged';

-- 3. Add attribution fields to user_attestations
ALTER TABLE public.user_attestations
  ADD COLUMN IF NOT EXISTS discovered_on_firstissue BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS attributed_via TEXT,
  ADD COLUMN IF NOT EXISTS discovered_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_user_attestations_firstissue
  ON public.user_attestations (created_at DESC)
  WHERE discovered_on_firstissue = true;
