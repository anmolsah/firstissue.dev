-- Read-only, aggregate baseline for a trusted operator in Supabase SQL Editor.
-- Cohorts use each user's first recorded SEO view per issue. The default shows
-- the past 90 days. A cohort matures 30 days after the end of its UTC week.
-- This counts candidate PR links. Manually verify before citing to sponsors.
-- It misses PR-only records where issue_url holds a /pull/ URL and does not
-- substitute repository-wide attribution. Exclude test accounts before use.
WITH first_views AS (
  SELECT user_id, lower(split_part(split_part(issue_url, '?', 1), '#', 1)) AS issue,
         min(created_at) AS viewed_at
  FROM public.issue_click_events
  WHERE source = 'seo' AND action = 'view_issue' AND user_id IS NOT NULL
    AND issue_url ~* '^https://github[.]com/[^/]+/[^/]+/issues/[0-9]+([?#].*)?$'
  GROUP BY 1, 2
), views AS (
  SELECT *, date_trunc('week', viewed_at AT TIME ZONE 'UTC')::date AS week_utc
  FROM first_views
  WHERE viewed_at >= now() - interval '90 days'
    AND viewed_at <= now()
), candidates AS (
  SELECT v.*, lower(c.pr_url) AS pr, c.pr_merged_at, c.pr_status,
         row_number() OVER (
           PARTITION BY v.user_id, lower(c.pr_url)
           ORDER BY v.viewed_at, v.issue
         ) AS pr_rank
  FROM views v
  LEFT JOIN public.contributions c
    ON c.user_id = v.user_id
   AND lower(c.issue_url) = v.issue
   AND c.pr_url IS NOT NULL
   AND c.pr_created_at >= v.viewed_at
   AND c.pr_created_at < v.viewed_at + interval '14 days'
   AND c.pr_created_at <= now()
), outcomes AS (
  SELECT *, (pr IS NOT NULL AND pr_rank = 1 AND pr_status = 'merged'
             AND pr_merged_at < viewed_at + interval '30 days'
             AND pr_merged_at <= now()) AS merged_in_window
  FROM candidates
)
SELECT week_utc,
       (week_utc + 37 <= (now() AT TIME ZONE 'UTC')::date) AS mature,
       count(DISTINCT user_id) AS viewers,
       count(DISTINCT (user_id, issue)) AS user_issue_pairs,
       count(DISTINCT pr) FILTER (WHERE pr_rank = 1) AS candidate_prs_14d,
       count(DISTINCT pr) FILTER (WHERE merged_in_window) AS candidate_merges_30d,
       count(DISTINCT user_id) FILTER (WHERE merged_in_window) AS contributors_with_merge
FROM outcomes
GROUP BY week_utc
ORDER BY week_utc DESC;
