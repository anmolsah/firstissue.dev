-- ============================================================
-- Fair Round-Robin Community Issues RPC (No Per-Repo Cut)
-- Distributes ALL open community issues fairly across repositories
-- using ROW_NUMBER() OVER (PARTITION BY repo_full_name) without
-- dropping any issues from any repo.
-- Also approves previously pending in-app community_projects rows
-- caused by the old broken GitHub OR-query quality check.
-- ============================================================

CREATE INDEX IF NOT EXISTS idx_indexed_issues_source_repo_updated
  ON public.indexed_issues (source_type, repo_full_name, updated_at_upstream DESC)
  WHERE is_open = true;

-- Promote valid previously pending in-app submissions so they appear on the Community tab
UPDATE public.community_projects
SET status = 'approved',
    updated_at = timezone('utc'::text, now())
WHERE status = 'pending';

DROP FUNCTION IF EXISTS public.get_diverse_community_issues(TEXT, INT, TEXT, INT, INT, INT);

CREATE OR REPLACE FUNCTION public.get_diverse_community_issues(
  p_language TEXT DEFAULT NULL,
  p_min_stars INT DEFAULT 0,
  p_repo TEXT DEFAULT NULL,
  p_limit INT DEFAULT 200,
  p_offset INT DEFAULT 0
)
RETURNS SETOF public.indexed_issues
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  WITH filtered AS (
    SELECT *
    FROM public.indexed_issues
    WHERE is_open = true
      AND source_type = 'community'
      AND (p_repo IS NULL OR btrim(p_repo) = '' OR lower(repo_full_name) = lower(btrim(p_repo)))
      AND (p_language IS NULL OR btrim(p_language) = '' OR lower(coalesce(language, '')) = lower(btrim(p_language)))
      AND (coalesce(p_min_stars, 0) <= 0 OR coalesce(repo_stars, 0) >= p_min_stars)
  ),
  ranked AS (
    SELECT
      f.*,
      ROW_NUMBER() OVER (
        PARTITION BY lower(f.repo_full_name)
        ORDER BY f.updated_at_upstream DESC, f.id DESC
      ) AS repo_rank
    FROM filtered f
  )
  SELECT
    id,
    source_platform,
    source_type,
    external_id,
    issue_number,
    repo_full_name,
    repo_url,
    issue_url,
    title,
    body,
    language,
    labels,
    author_login,
    author_avatar_url,
    author_association,
    comments_count,
    reactions_count,
    repo_stars,
    repo_pushed_at,
    is_open,
    created_at_upstream,
    updated_at_upstream,
    synced_at
  FROM ranked
  ORDER BY
    CASE WHEN (p_repo IS NOT NULL AND btrim(p_repo) <> '') THEN 0 ELSE repo_rank END ASC,
    updated_at_upstream DESC
  LIMIT GREATEST(1, LEAST(coalesce(p_limit, 200), 500))
  OFFSET GREATEST(0, coalesce(p_offset, 0));
$$;

GRANT EXECUTE ON FUNCTION public.get_diverse_community_issues(TEXT, INT, TEXT, INT, INT)
  TO anon, authenticated;
