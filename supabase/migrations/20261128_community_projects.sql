-- Migration: Community Submitted Projects ("Add Your Project" feature)
-- Supports both instant in-app submissions (verified via submit-project Edge Function)
-- and PR-based submissions synced from data/community-projects.json.

CREATE TABLE IF NOT EXISTS public.community_projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  repo_full_name TEXT NOT NULL,
  owner TEXT NOT NULL,
  repo_name TEXT NOT NULL,
  html_url TEXT NOT NULL,
  homepage TEXT,
  description TEXT,
  language TEXT,
  category TEXT NOT NULL DEFAULT 'DevTools',
  stars INTEGER NOT NULL DEFAULT 0,
  forks INTEGER NOT NULL DEFAULT 0,
  good_first_issue_count INTEGER NOT NULL DEFAULT 0,
  license_spdx TEXT,
  has_contributing BOOLEAN NOT NULL DEFAULT false,
  last_pushed_at TIMESTAMPTZ,
  status TEXT NOT NULL DEFAULT 'approved' CHECK (status IN ('approved', 'pending', 'rejected')),
  submission_note TEXT,
  quality_checks JSONB NOT NULL DEFAULT '{}'::jsonb,
  submitted_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  submitted_by_username TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_community_projects_repo_lower
  ON public.community_projects (lower(repo_full_name));

CREATE INDEX IF NOT EXISTS idx_community_projects_status_stars
  ON public.community_projects (status, stars DESC);

ALTER TABLE public.community_projects ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'community_projects'
      AND policyname = 'Approved community projects are publicly viewable'
  ) THEN
    CREATE POLICY "Approved community projects are publicly viewable"
      ON public.community_projects
      FOR SELECT
      USING (status = 'approved' OR auth.uid() = submitted_by);
  END IF;
END $$;

GRANT SELECT ON public.community_projects TO anon, authenticated;
