# GitHub connections and contribution reporting

## Release checklist

1. Check the target project and existing policies. If a shared GitHub token was previously bundled, revoke and replace it. If existing profile tokens were accessible to other users, invalidate those OAuth grants and have affected users reconnect. Moving the stored values cannot undo prior exposure. Never copy credentials into support logs.
2. Configure the build's optional `SEO_GITHUB_TOKEN` or `GITHUB_TOKEN` and the Edge Functions' read-only `GITHUB_API_TOKEN` using server secret settings. Remove any legacy browser GitHub token setting. [Vite exposes client-prefixed variables](https://vite.dev/guide/env-and-mode).
3. Confirm the click events, attribution, bookmarks, profiles and [badge migration](../supabase/migrations/20261220_badge_credentials.sql) are installed. Apply [the new migration](../supabase/migrations/20261221_private_github_and_attribution.sql) in a coordinated release. It copies saved tokens to a service-only table, clears the previous columns and blocks new secrets in profiles. The older client and sync function cannot keep using those columns.
4. Deploy `github-data`, `github-sync`, `verify-contribution`, `kb-query` and `submit-project` from the same revision, then release the frontend. If a deployment fails, keep the private storage boundary in place while fixing the affected component.
5. In a consenting test account, follow a public issue through login. Check the exact repository and issue, an authenticated view event, and a subsequent linked PR. Verify the same PR in Proof of Work. Confirm there is a single result in the reporting view. Test an unrelated PR in the same repo and an issue first opened after the PR. Both should be excluded. Repeat the issue lookup after a session refresh.

## What the report measures

A signed-in person visited or saved a particular issue on FirstIssue.dev before opening a PR that GitHub links to that issue. The [GitHub closing issues field](https://docs.github.com/en/graphql/reference/pulls) includes manual links. A text mention, repository visit, unrelated task or assignment alone earns no credit. When several links qualify, the earliest eligible recorded discovery wins. These are platform-associated PRs. This does not establish causality or a developer's first-ever merge.

Use the following aggregate from a trusted database session. The view combines sync and verified attestations, groups by user and canonical PR URL, and excludes legacy rows without exact issue evidence. Restrict any sponsor report to a dated cohort and exclude staff tests.

```sql
select count(distinct user_id) as contributors,
       count(*) as prs_opened,
       count(pr_merged_at) as prs_merged
from public.verified_firstissue_prs
where pr_created_at >= now() - interval '30 days';
```

Earlier click and bookmark timestamps predate the new database protections. Use a post-release discovery cutoff for audited reports. The sync checks up to 100 recent PRs and 100 assigned issues per account. The lookup checks up to 100 linked issues per PR. Older or missing links, GitHub outages, and incomplete discovery history can cause undercounting. Re-sync before reporting. Public illustrations, badges, and every GitHub PR in the profile remain separate from the attribution count.

## Local checks

Run `node --test scripts/attribution.test.mjs scripts/badges.test.mjs scripts/seo/issueDeepLink.test.mjs` with Node 24. The tests use synthetic identities and mocked GitHub responses. The [in-memory PostgreSQL checks](badge-credentials.md#tests) also exercise token isolation, protected timestamps and deduplication.
