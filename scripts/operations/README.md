# FirstIssue.dev launch checks

## Run locally

Use Node 24 and the locked dependencies. Run `npm run test:load -- --smoke` for the 100-request CI check or `npm run test:load` for all five bursts. The runner has no target URL or credentials. It replaces outgoing fetch, the Supabase client and Deno environment with fixtures. Each burst starts one request per simulated user in the same process. Later bursts reuse earlier user IDs to exercise cooldowns.

The mix covers Explore, Trending, natural language parsing, Smart Match, FirstMate streaming, contribution sync, expired sessions and per-user GitHub throttling. The runner checks results, stream previews, AI settlements and the number of GitHub calls for throttled users. It exits with an error on unexpected responses or unrecognized HTTP calls.

| Concurrent requests | Expected 401 | Expected 429 | Expected 200 | Successful AI settlements |
| ---: | ---: | ---: | ---: | ---: |
| 100 | 5 | 5 | 90 | 20 |
| 250 | 13 | 13 | 224 | 52 |
| 500 | 25 | 25 | 450 | 100 |
| 1,000 | 50 | 50 | 900 | 200 |
| 2,000 | 100 | 100 | 1,800 | 400 |

Local timings include JavaScript scheduling and response decoding. They exclude hosted database work, network time, real OAuth, Redis latency, provider queues and Edge cold starts. Use these checks for regressions. They cannot predict the number of students who can sign in at once.

## Deployment and monitoring

Publish the frontend and redeploy `github-data`, `github-sync`, `smart-match` and `kb-query` with their shared helpers. No new secrets or migrations are needed. To roll back, redeploy the previous frontend and function versions together with their matching shared helpers.

In [Supabase Logs Explorer](https://supabase.com/docs/guides/platform/logs), filter function logs for `edge_request_v1`. Review each operation separately over the same time window. Exclude OPTIONS. The wrapper takes a random 10% sample and also records slow responses, HTTP errors, flagged fallbacks and upstream errors. Use **only sampled=true** for percentiles, error rates and cache hit rates. Use all records to diagnose individual failures. Use platform invocation counts for traffic totals and gateway failures. Logs can be dropped under load.

- Compare `readyMs` for public Explore hits against 300 ms and common searches against 1,500 ms. Separate stale results, misses and joined requests. A miss can also mean Redis is unavailable. Check Redis and GitHub limits before changing database capacity.
- Review responses over 10 seconds for sync and 8 seconds for Smart Match. Inspect upstreamStatus separately from status. Look for 429s, exhausted allowances and reconnect prompts before retrying.
- FirstMate readyMs stops when the handler returns a response. Check the existing `[kb-query]` completion logs for outcome, firstTextMs, retrievalMs and totalMs. Review slow streams even on HTTP 200. Initial goals are first text within 1 second and retrieval within 300 ms.
- In [Umami](https://umami.is/docs/tracker-functions), look for `page_timing_v1` (10% of newly opted-in page loads) and `client_error_v1` (first error and first unhandled rejection per page). Timings cover the initial document through 15 seconds or first hide, whichever comes first. LCP is an early estimate where supported. SPA transitions need separate browser checks. These events omit free text, URLs with identifiers, error details and referrers. Older consent records alone do not enable them.
- Suggested starting alarm for staging and event day: investigate if platform 5xx exceeds 1% for five minutes with at least 100 requests, or if p95 breaches the targets for two consecutive windows with adequate samples. Confirm a named responder receives a test notification before relying on alerts. This repository does not configure an external notification channel.

## Database maintenance

With approval, run [maintenance-report.sql](../maintenance-report.sql) in a dedicated SQL session. It uses a read-only transaction, a five-second timeout per statement and ends with rollback. On interruption, roll back the session. Compare snapshots with the same statistics reset time. Check lock waits, connection headroom, temporary file growth, deadlocks and tables with rising dead rows or stale analyze statistics. Investigate invalid indexes before removing or rebuilding anything.

Review [Supabase Advisors](https://supabase.com/docs/guides/database/database-linter) alongside the routine list and Auth settings. Verify every privileged function against its callers and role tests. Check schema qualification and trusted search paths before proposing grant changes. Inspect scheduled indexing and sync failures, outstanding usage reservations and expired job retention without clearing data. Confirm backups and rehearse [PostgreSQL upgrades](https://supabase.com/docs/guides/platform/upgrading) on a disposable copy before scheduling maintenance. The SQL report changes no settings.

## Before inviting students

Use a separately approved staging project with synthetic accounts, disposable records and provider test doubles. Verify the deployment and rollback first. Exercise real browser sign-in and redirects at low volume with test accounts. Simulate the authenticated workload with isolated sessions for higher volumes. Never send bulk sign-ins or chargeable requests to external providers.

Start at 100, then 250, 500, 1,000 and 2,000 simultaneous sessions. Hold each tier for five minutes and allow recovery between tiers. Check both cold and warm caches, OAuth handoff, tab switching, FirstMate completion, bookmarks, sync and duplicate PR credit. Watch database connections, CPU, memory, pool waits, error rates and per-operation p95. Stop on data isolation errors, incorrect credits, sustained 5xx or exhausted connection headroom. Resume only after identifying the cause and repeating the last healthy tier. Set the initial invitation batch below the largest stable staging tier.
