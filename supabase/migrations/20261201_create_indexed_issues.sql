-- ============================================================
-- Indexed Issues — Unified multi-platform issue index
-- Stores open beginner-friendly issues extracted from:
--   - community_projects (maintainer-submitted repos)
--   - trusted_repos (curated catalog)
--   - startup_orgs (startup repositories)
-- Designed to support GitHub today and GitLab/Codeberg/Gitea next.
-- ============================================================

CREATE TABLE IF NOT EXISTS public.indexed_issues (
  id                  BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  source_platform     TEXT        NOT NULL DEFAULT 'github',      -- 'github' | 'gitlab' | 'codeberg' | 'gitea'
  source_type         TEXT        NOT NULL DEFAULT 'community',   -- 'community' | 'trusted' | 'startup'
  external_id         TEXT        NOT NULL,
  issue_number        INT         NOT NULL,
  repo_full_name      TEXT        NOT NULL,                       -- 'owner/repo'
  repo_url            TEXT        NOT NULL,
  issue_url           TEXT        NOT NULL,
  title               TEXT        NOT NULL,
  body                TEXT,
  language            TEXT,
  labels              JSONB       NOT NULL DEFAULT '[]'::jsonb,
  author_login        TEXT,
  author_avatar_url   TEXT,
  author_association  TEXT,
  comments_count      INT         NOT NULL DEFAULT 0,
  reactions_count     INT         NOT NULL DEFAULT 0,
  repo_stars          INT,
  repo_pushed_at      TIMESTAMPTZ,
  is_open             BOOLEAN     NOT NULL DEFAULT true,
  created_at_upstream TIMESTAMPTZ NOT NULL,
  updated_at_upstream TIMESTAMPTZ NOT NULL,
  synced_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT indexed_issues_unique_repo_issue UNIQUE (source_platform, repo_full_name, issue_number)
);

CREATE INDEX IF NOT EXISTS idx_indexed_issues_open_source_updated
  ON public.indexed_issues (is_open, source_type, updated_at_upstream DESC);

CREATE INDEX IF NOT EXISTS idx_indexed_issues_repo
  ON public.indexed_issues (repo_full_name);

CREATE INDEX IF NOT EXISTS idx_indexed_issues_language
  ON public.indexed_issues (language)
  WHERE is_open = true;

CREATE INDEX IF NOT EXISTS idx_indexed_issues_synced_at
  ON public.indexed_issues (synced_at DESC);

-- ── Row Level Security ──────────────────────────────────────
-- Public read for open issues; writes restricted to service_role Edge Functions.

ALTER TABLE public.indexed_issues ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public can read open indexed issues"
  ON public.indexed_issues
  FOR SELECT
  TO anon, authenticated
  USING (is_open = true);
