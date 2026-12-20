# FirstIssue.dev growth and sponsorship review

20 December 2026 · Internal working plan for Anmol Sah

## The decision

Spend the next month proving that a newcomer can find a suitable issue, run the project and submit a useful change. Start with two maintainers and one campus club. Use their results to decide where to invest the next month. Defer paid acquisition, more language pages and a large multi-forge rollout while the first cohort runs.

[Good First Issue](https://goodfirstissue.dev/) already helps people find tasks in popular projects. [CodeTriage](https://www.codetriage.com/) gives people a reason to return by emailing issues from repositories they pick. FirstIssue.dev has a distinctive combination of project setup guidance, issue discovery and PR verification. Lead with a concrete demonstration of that journey.

**Proposed homepage promise**  
Find an open issue, get the project running and track your first pull request through review.

**Primary action** · Browse issues by language  
**Secondary action** · See a real contribution walkthrough

## Evidence and limitations

| Checked | Observation | Decision |
| --- | --- | --- |
| [Live directory](https://firstissue.dev/good-first-issues) and [language sitemap](https://firstissue.dev/sitemap-good-first-issues.xml) | 16 language pages, 24 listings each. Across the snapshots dated 20 Dec, 384 distinct GitHub issue IDs from 279 repositories. All language pages included their own canonical URL and none had a noindex directive. | Good crawlable foundation. This measures inventory only. It does not prove current availability, Google indexing or traffic. |
| Live issue selection | 201 listings carried the exact good first issue label, ignoring case. The other 183 (47.7%) did not. The [generator](../scripts/generate-seo-pages.mjs) accepts help wanted too. | Separate maintainer-labelled beginner tasks from broader requests for help. Show both groups with accurate labels and different explanations. |
| Production versus workspace | All 384 live titles still linked directly to GitHub at audit time. The local build routes them through signed-in Explore. | Release the tested version before starting a campaign. Verify a signed-out click, OAuth return, issue load and analytics insert against production with a consenting test user. |
| [Homepage](../src/pages/LandingPage.jsx) | The counter animates to 2,000 and the issue total is fixed at 1,420. The main browse button opens gated Explore. | These numbers may refer to a wider audience or index. Replace them with dated, reproducible metrics or remove them from the site, metadata and pitches. Route browsing to the public directory and keep the login gate on issue opening. |
| [Project list](../data/community-projects.json) and local Git history | 9 listed projects under 8 owners including FirstIssue.dev. From 20 Nov through 19 Dec IST, 68 non-merge commits under 16 author names, 14 with one commit each. | Start with the 7 outside owners. Author names are a community signal, not verified platform accounts. Invite a second contribution with a specific follow-up task. |
| [Funding file](https://firstissue.dev/funding.json), [discovery file](https://firstissue.dev/.well-known/funding-manifest-urls) and [GitHub Sponsors](https://github.com/sponsors/anmolsah) | Both files responded successfully. The manifest passed its published v1.1.0 schema and lists four one-time ₹75,000 milestones. The public GitHub Sponsors page showed a $20 monthly tier. | Make the project easy to sponsor from the README and footer. Keep the $9/month software subscription separate. Funding requests are plans, not money received. |

No Search Console, Umami or production Supabase report was available for this audit. Do not claim an active user count, conversion rate, ranking, revenue or number of first-ever PRs based on this review.

## Fix in order

### Before promoting

1. **Protect credentials.** [Explore](../src/pages/ExplorePage.jsx) and [public profiles](../src/pages/PublicProfilePage.jsx) reference VITE_GITHUB_TOKEN. [Vite exposes prefixed variables to browser code](https://vite.dev/guide/env-and-mode). Remove this option from client code and examples. Use server-only secrets for the build and Edge Functions. If a real token was shipped, revoke and replace it. This audit identified a code path, not a confirmed leak.
2. **Make the promise match the experience.** Link the main browse button to /good-first-issues. Put “Sign in to open an issue and track your PR” before the list for guests. Keep titles and labels readable without JavaScript. Show the repository and number on the login screen. Test Back, refresh, cancelled login and returning contributors on mobile.
3. **Avoid wasting a beginner’s first hour.** Use a dedicated beginner group, exclude locked tasks and flag any newly assigned, closed or PR-linked issues when opening. Show two current alternatives from the same language if unavailable. Keep “help wanted” as a secondary group. Never imply maintainers have agreed to mentor unless they have.
4. **Prevent stale listings.** The six-hour [database sync](../.github/workflows/sync-indexed-issues-cron.yml) is separate from build-time HTML generation. Confirm production rebuild cadence. Schedule a refresh at least daily, alert on missing snapshots and keep a timestamped last successful snapshot for temporary API failures. Update sitemap lastmod only when meaningful content changes, following [Google’s sitemap guidance](https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap).
5. **Keep attribution credible.** The [sync code](../supabase/functions/github-sync/index.ts) uses substring matches, so #12 can match #123. It also uses issue creation time for assignment time. Parse complete references with repository context, prefer GitHub-confirmed links, and use real assignment timestamps or unknown. The [attribution helper](../supabase/functions/_shared/attribution.ts) can credit another issue in the same repo within 60 days. Keep that as a separate assisted measure. Deduplicate by PR URL. Test cross-repo links, reassignment, multiple PRs, PRs opened before discovery and renamed repos.
6. **Protect reporting integrity.** Check deployed policies against the [original unrestricted insert policy](../supabase/migrations/20260919_create_issue_click_events.sql). Bind signed-in events to the authenticated account on the server. Align the privacy notice with the stored issue URL, account, event time, source, purpose and retention. Share only aggregate reports. Exclude staff tests and do not sell contributor data or ranking.

### During the first month

- **Performance.** The local build reported about 1.65 MB of main JavaScript before compression, 455 KB gzip. Lazy-load authenticated routes, AI and export tools. Compare mobile load and interaction times for the public directory before and after. Bundle size alone cannot establish user latency.
- **Search.** In Search Console, check both live sitemaps, inspect the hub and five priority language pages, then export 28 days of page, query, click, impression, CTR and position data. Compare each language against its own prior 28 days. High impressions with weak CTR suggest a title or intent test. Strong clicks with few issue selections suggest listing quality. Expand only after seeing query demand.
- **Content.** Publish one real setup walkthrough per week with a maintainer’s approval. Start with JavaScript tests and Python documentation. Include the exact failing command, expected output, minimal fix, test and reviewed PR. Link from the matching directory page, contributor guide and maintainer README. Avoid bulk near-duplicate framework pages.
- **Retention.** Offer an opt-in reminder 48 hours after opening a kit, with “I’m stuck”, “I opened a PR” and “Pick a different issue”. Give maintainers a way to pause promotion. Send one reminder and measure return visits and opt-outs.

## The weekly scorecard

Use distinct signed-in contributors who opened a verified issue and later had a PR explicitly linked to that same issue merged as the primary outcome. Publish the observation window. Call this a platform-associated merge. Reserve “first-ever” for cases backed by sufficient history.

| Stage | Measure | Action if weak |
| --- | --- | --- |
| Reach | Search Console organic clicks and public visits by language and channel | Improve a page with existing demand or repeat the best partner placement. |
| Intent | Sessions selecting an issue / eligible listing sessions | Test beginner-only results, issue age and clear scope. |
| Login | Successful returns / sign-in starts for that selection | Check OAuth failures and phone browsers. Explain the value before the prompt. |
| Activation | Exact issue loads / successful returns, then kits opened or tasks saved within 7 days | Investigate stale issues, setup quality and GitHub API failures. |
| Contribution | Unique linked PRs opened within 14 days of discovery, merged within 30 days | Check setup blockers and maintainer response time. Count pending reviews separately. |
| Retention | Contributors opening a second distinct issue in days 7–30 / eligible activated contributors | Send a relevant opt-in next task. |

The current SEO view is recorded after successful issue load. It misses anonymous selections and failed returns. Add listing_view, issue_selected, login_started, login_returned, issue_load_failed and kit_opened. Carry a short-lived random selection ID, language and campaign through the return. Keep signed-in direct opens separate from OAuth conversions. Avoid sending user IDs, emails, OAuth parameters or free-text queries to web analytics. Use [the read-only baseline query](firstissue-impact.sql) for a conservative first check. Compare only mature cohorts and manually check PR references before publishing.

## 30-day distribution experiment

| Days | Work | Evidence needed |
| --- | --- | --- |
| 1–7 | Release and test routing. Establish the funnel baseline. Invite the 7 outside repo owners individually. Ask for one scoped task and a review window. | Two consenting maintainers and a short list of tasks. If review capacity is unavailable, use a sandbox exercise. |
| 8–14 | Ask two [FOSS Clubs](https://platform.fossunited.org/clubs) to host one 90-minute lab. Provide a registration page, prerequisites and a dated agenda. Record a 45-second walkthrough using one real public issue. | One host, one date, and capacity for up to 25 learners. Secure permission before using any logo. |
| 15–21 | Run the lab. Start with setup, then paired reproduction and testing, then mentor review. Assign one pair per task. Use spare tasks as exercises only. | Record attendance, successful local setup, blockers and voluntary PR links. No PR quotas. |
| 22–30 | Follow up at 48 hours and 14 days after the lab, even if that extends past day 30. Publish an approved case study and send the proposal to three relevant partners. | Compare outcomes per volunteer hour by channel. Repeat the channel with useful submissions and willing maintainers. |

Use links such as [Python club workshop](https://firstissue.dev/good-first-issues/python?utm_source=foss_club&utm_medium=workshop&utm_campaign=first_pr_lab) and [JavaScript demo](https://firstissue.dev/good-first-issues/javascript?utm_source=linkedin&utm_medium=video&utm_campaign=first_pr_lab). Keep campaign names consistent. These parameters can measure landing traffic today. User-level PR attribution to those campaigns needs the additional instrumentation above.

**Workshop agenda** · 10 minutes to choose a task, 25 for setup, 25 for reproduction, 20 for peer review and 10 for follow-up. Record unfinished tasks honestly. A clear reproduction can be a useful outcome without a PR.

**Decision rule** · If fewer than half the attendees can run the project, fix setup before recruiting more clubs. If a partner has a review backlog, stop sending new contributors there. These are proposed operating rules, not industry benchmarks.
