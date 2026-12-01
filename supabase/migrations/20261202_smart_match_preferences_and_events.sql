-- ============================================================
-- Smart Match Preferences & Funnel Analytics
-- 1. profiles.smart_match_preferences (JSONB) so Detect -> Confirm -> Match
--    preferences follow the user across devices and logins.
-- 2. smart_match_events table to measure matches shown, clicks,
--    Contribution Kits opened, dismissals, and preference updates.
-- ============================================================

-- 1. Persistent Smart Match preferences on profiles
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS smart_match_preferences JSONB DEFAULT NULL;

COMMENT ON COLUMN public.profiles.smart_match_preferences IS
  'User-confirmed Smart Match preferences: { stack: string[], workTypes: string[], timeBudget: "quick"|"weekend"|"deep", fastMergeOnly: boolean, updatedAt: string }';

-- 2. First-party Smart Match funnel events
CREATE TABLE IF NOT EXISTS public.smart_match_events (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id     UUID        REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  run_id      TEXT,
  event_type  TEXT        NOT NULL,  -- 'matches_shown' | 'issue_click' | 'kit_opened' | 'issue_dismissed' | 'preferences_saved'
  issue_url   TEXT,
  repo        TEXT,
  metadata    JSONB       NOT NULL DEFAULT '{}'::jsonb,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_smart_match_events_created_at
  ON public.smart_match_events (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_smart_match_events_type_created
  ON public.smart_match_events (event_type, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_smart_match_events_user_created
  ON public.smart_match_events (user_id, created_at DESC)
  WHERE user_id IS NOT NULL;

ALTER TABLE public.smart_match_events ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'smart_match_events'
      AND policyname = 'Users can insert own smart match events'
  ) THEN
    CREATE POLICY "Users can insert own smart match events"
      ON public.smart_match_events
      FOR INSERT
      TO authenticated
      WITH CHECK (user_id IS NULL OR user_id = auth.uid());
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'smart_match_events'
      AND policyname = 'Users can read own smart match events'
  ) THEN
    CREATE POLICY "Users can read own smart match events"
      ON public.smart_match_events
      FOR SELECT
      TO authenticated
      USING (user_id = auth.uid());
  END IF;
END $$;
