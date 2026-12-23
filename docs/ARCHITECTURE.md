# FirstIssue.dev architecture

FirstIssue.dev helps contributors find an open-source issue, understand the repository and follow a pull request (PR) through review. Anyone can browse the public directories and guides. Signing in with GitHub lets the app record an issue visit and later check whether the contributor opened a PR linked to that issue.

## System overview

Vercel serves the web application. Supabase provides authentication, Postgres and Edge Functions. GitHub supplies repository and contribution data. GitHub Actions refreshes shared indexes independently of a contributor’s session.

```mermaid
flowchart TD
  Site["Vercel"] -->|Pages and assets| UI["React application"]
  UI -->|Sign in| Auth["Supabase Auth"]
  Auth -->|OAuth| GH["GitHub"]
  UI -->|Search and issue lookups| GH
  UI -->|Data API and RPCs| DB[("Supabase Postgres")]
  UI -->|Function calls| Edge["Supabase Edge Functions"]
  Edge -->|REST and GraphQL| GH
  Edge -->|Read and write| DB
  Edge -->|Embeddings and generation| AI["OpenRouter"]
  Jobs["GitHub Actions"] -->|Refresh issue index| Edge
  Jobs -->|Index documentation| DB
```

### Where the code lives

| Area | Responsibility | Entry points |
| --- | --- | --- |
| Web application | React Router selects pages. Context providers supply session and supporter state. TanStack Query caches fetched data and refreshes it after mutations. | [Application](../src/App.jsx) · [Contexts](../src/contexts) · [Queries](../src/hooks/queries) |
| Build and delivery | Vite bundles the client. The build prerenders public routes and generates issue directories and a sitemap. Vercel handles routing and response headers. | [Build commands](../package.json) · [Prerendering](../scripts/prerender-static-routes.mjs) · [SEO generation](../scripts/generate-seo-pages.mjs) · [Vercel config](../vercel.json) |
| Backend | Edge Functions handle GitHub sync, project submissions, AI requests, contribution verification and billing. Shared modules implement common checks. | [Functions](../supabase/functions) · [Shared modules](../supabase/functions/_shared) |
| Storage | Postgres stores project listings, issue indexes, bookmarks, contribution evidence, badge credentials and knowledge base passages. Migrations define tables, access policies, views and database functions. | [Migrations](../supabase/migrations) · [Database tests](../supabase/tests) |
| Background work | Scheduled workflows refresh issues, repository health and external guides. Other workflows respond to changes in the repository. | [GitHub Actions](../.github/workflows) · [Indexing guide](firstmate-kb-sync.md) |

## Issue discovery

The app serves different kinds of issue lists. They can differ in freshness because each one updates at a different time.

| Surface | Data source | When it changes |
| --- | --- | --- |
| [Public language directories](../src/pages/GoodFirstIssuesPage.jsx) | The SEO build queries GitHub and generates public HTML. | The next build updates the published snapshot. |
| [Explore search](../src/pages/ExplorePage.jsx) | The client queries GitHub directly or through [github-data](../supabase/functions/github-data/index.ts). | A search can fetch fresh results, subject to caching and GitHub availability. |
| Community and trusted repositories | [submit-project](../supabase/functions/submit-project/index.ts) validates a repository and records it as pending or approved. [sync-indexed-issues](../supabase/functions/sync-indexed-issues/index.ts) refreshes eligible repositories in `indexed_issues`. | Approved submissions trigger an indexing attempt. A [scheduled workflow](../.github/workflows/sync-indexed-issues-cron.yml) runs every six hours. |

### Opening an issue after login

The [directory link](../src/utils/issueDeepLink.js) carries the repository and its local issue number through `/explore`. For example, `/explore?repo=owner%2Frepo&issue=42&from=seo` identifies `owner/repo#42` even if that issue has dropped out of the search results.

1. For a signed-out visitor, the [login return logic](../src/utils/postLoginRedirect.js) preserves the destination through GitHub sign-in.
2. [Explore](../src/pages/ExplorePage.jsx) opens the [issue detail page](../src/pages/IssueDetailPage.jsx) for that target. It uses the session’s GitHub provider token when available and calls `github-data` otherwise.
3. The page records a view after the exact issue loads. An unavailable issue or a PR returned by the issue endpoint does not count as a successful view.

## Contribution tracking and verification

Status and Profile enable [automatic synchronization](../src/hooks/queries/useGitHubSyncMutation.js) on mount and set a two-minute timer while enabled. The [client service](../src/services/githubSync.js) invokes [github-sync](../supabase/functions/github-sync/index.ts). The function checks that the GitHub account matches the signed-in identity before processing activity.

```mermaid
sequenceDiagram
  participant UI as Status or Profile
  participant Sync as github-sync
  participant GH as GitHub
  participant DB as Postgres
  UI->>Sync: Request sync with user session
  Sync->>GH: Check identity and fetch assignments and authored PRs
  Sync->>DB: Read earlier issue views and bookmarks
  Sync->>GH: Request linked issues through GraphQL
  Sync->>Sync: Match exact issue URLs and timestamps
  Sync->>DB: Upsert contributions and badge evidence
  Sync-->>UI: Return sync result
  UI->>DB: Refresh cached contribution queries
```

### What each record establishes

| Record | What it represents |
| --- | --- |
| [Contribution tree](../src/pages/ContributionBookPage.jsx) | Community members add an entry to [contributors.json](../src/data/contributors.json) through a repository PR. The tree is a community showcase. |
| [Activity history](../src/hooks/queries/useContributions.js) | Synced assignments and PRs can appear in a user’s history even when the user discovered the work elsewhere. |
| [FirstIssue.dev attribution](github-attribution.md) | The contributor viewed or bookmarked the exact issue before opening a PR that GitHub links to it. The [matching logic](../supabase/functions/_shared/attribution.ts) selects the earliest eligible discovery. The reporting view deduplicates PRs per user. |
| [Proof of Work](../supabase/functions/verify-contribution/index.ts) | The verification function checks GitHub authorship and contribution evidence before recording an attestation. |
| [Badge credentials](badge-credentials.md) | Artwork is public. An eligible account can publish a revocable verification link. The [credential migration](../supabase/migrations/20261220_badge_credentials.sql) separates server-written activity evidence from editable contribution records. |

Sync searches up to 100 assigned issues and 100 authored PRs per account. The attribution lookup checks up to 100 linked issues per PR. Missing links, incomplete history and API failures can reduce reported totals. Attribution establishes an association with FirstIssue.dev. It cannot establish that a PR was the developer’s first contribution.

## FirstMate and contributor tools

- **Knowledge base.** The [guide workflow](../.github/workflows/sync-kb-docs.yml) processes changes to tracked contribution guides on `main`. A [separate scraper](../.github/workflows/scrape-cron.yml) refreshes external documentation. The [source catalog](../scripts/kb/catalog.mjs) limits which local documents can enter the index.
- **FirstMate.** [kb-query](../supabase/functions/kb-query/index.ts) requests an embedding through OpenRouter, then searches Postgres using full-text search and pgvector. If hybrid retrieval is unavailable, the function can fall back to vector search. Retrieved passages supply context for the answer.
- **Issue assistance.** [Smart Match](../supabase/functions/smart-match/index.ts) helps users choose issues. The [Contribution Kit](../supabase/functions/contribution-kit/index.ts) uses repository files to prepare setup guidance. When configured, Upstash Redis caches repository data to reduce repeated GitHub requests.

## Access and billing boundaries

- **GitHub connection.** [AuthContext](../src/contexts/AuthContext.jsx) can receive the provider token in the browser and calls `save_my_github_token` to save it for server use. The [connection migration](../supabase/migrations/20261221_private_github_and_attribution.sql) keeps saved tokens separate from public profiles and denies ordinary clients direct access to `github_connections`.
- **Database access.** Table grants, row-level security policies and database functions govern client access. Privileged server operations must validate the caller or event before writing data. Keep service credentials and model API keys out of the browser bundle.
- **Supporter access.** The [Support page](../src/pages/SupportPage.jsx) starts checkout through [create-checkout](../supabase/functions/create-checkout/index.ts). The [Dodo Payments webhook](../supabase/functions/dodo-webhook/index.ts) verifies event signatures before updating supporter records.

## Development and release checks

Follow the [local setup guide](LOCAL_SETUP.md) or [self-hosting guide](SELF_HOSTING.md). With dependencies installed and Node.js 24, these tests exercise login redirects, exact issue matching, attribution and badge behavior using synthetic data and mocked GitHub responses.

```sh
node --test scripts/seo/issueDeepLink.test.mjs scripts/attribution.test.mjs scripts/badges.test.mjs
```

For changes that span database policies, functions and client code, coordinate deployment using the [GitHub connection checklist](github-attribution.md#release-checklist) and [badge release order](badge-credentials.md#release-order). The [knowledge base guide](firstmate-kb-sync.md) covers indexing and its separate validation steps.
