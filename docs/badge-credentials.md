# Badge credentials

Everyone can view the illustrations and requirements at `/badges`. Viewing a page never creates a credential. The owner chooses **Create verification link** on the badge detail page or in Profile → Achievements. This publishes their GitHub handle, badge and credential issue date to anyone with the link. It also opens the download and sharing controls. The same badge and account reuse one URL until revocation.

The PNG includes the URL. The README snippet links the generic SVG to that same credential. Anyone can save public artwork, copy a link or edit a screenshot. Check the handle and badge on the live `https://firstissue.dev/verify/<uuid>` page to establish ownership. The date there is when FirstIssue issued the credential. It may be later than the contribution.

## Release order

1. Apply [the credential migration](../supabase/migrations/20261220_badge_credentials.sql) to the intended Supabase project first. It requires the existing profiles, projects, FirstMate feedback and Proof of Work schema. It creates empty credential and activity tables and grants access through narrow RPCs.
2. Deploy `github-sync` and `verify-contribution` to the same project. Keep service credentials in the Edge Functions environment. Both functions require the GitHub account ID to match the linked OAuth identity.
3. Release the web build and [Vercel routing configuration](../vercel.json) together. The links embedded in exported images and snippets use the production origin.
4. Open Profile with a test account to run GitHub sync. Confirm a valid PNG, a signed-out verification visit, a second account without the badge, revocation and reissue. Check that the old URL stops verifying.

## Existing accounts

The migration deliberately leaves historical browser-writable contributions out of the evidence table. The next successful GitHub sync records trusted activity. The current sync fetches up to 100 recently updated PRs and 100 assigned issues at a time. Older activity outside those results may require a separate authenticated history backfill. Legacy proofs need a matching synced merge. New proofs store the checked GitHub author ID. Project awards require distinct saved live URLs with a nonempty tech stack. Mentor awards require a saved correction. Early adopter eligibility uses signup order in Auth.

If the profile's local milestone estimate differs from server evidence, the sharing controls stay unavailable. Never bulk-copy client-editable rows to bypass that check. Revoking removes a credential. Recreating it requires eligibility again and gives it a fresh ID.

## Tests

Run `node --test scripts/badges.test.mjs scripts/seo/issueDeepLink.test.mjs` to check public previews, share destinations and the download guard. For PostgreSQL tests, install the temporary test dependency outside the checkout and pass that directory to the runner.

```powershell
$testRoot = Join-Path $env:TEMP 'firstissue-badge-sql-tests'
npm install --prefix $testRoot --ignore-scripts @electric-sql/pglite
node scripts/test-badge-permissions.mjs $testRoot
```

The runner uses an in-memory PostgreSQL database with synthetic identities and roles. It never connects to a Supabase project.
