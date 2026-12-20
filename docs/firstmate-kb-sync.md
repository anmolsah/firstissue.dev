# FirstMate knowledge base release

## Local review

Use Node 24 and a Git checkout. The indexer and public AI files read committed blobs from HEAD. Uncommitted changes, ignored files, symlinks, README files, root templates and unapproved general documentation are excluded. Use lowercase hyphenated guide paths in `firstissue-doc/<section>/<article>.md` and include title frontmatter. Review the Markdown as public content before merging. The six additional general references are listed in [catalog.mjs](../scripts/kb/catalog.mjs). They are only used by the local document indexer.

`npm run generate:llms` rebuilds both public files without credentials. The app build runs this before Vite copies public assets. The summaries live in [the short template](../scripts/kb/llms.md) and [the full template](../scripts/kb/llms-full.md). Guide links and full articles are generated.

Run the local checks without any Supabase connection or embedding provider.

```sh
npm run test:kb
npm install --prefix ./node_modules/.kb-sql-test --no-save --ignore-scripts --no-audit --no-fund @electric-sql/pglite@0.6.3 @electric-sql/pglite-pgvector@0.1.3
node scripts/kb/test-database.mjs
```

## Staged rollout

1. Obtain approval for production access. Run [the read-only source audit](../scripts/kb/audit-sources.sql) in an authorized operator session. Compare sources to the approved paths and review legacy basenames and unexpected sources privately. Keep a baseline count per external URL. Check deployed roles and policies for earlier access. If private notes were uploaded, review exposure to readers and the embedding provider and rotate any affected credentials.
2. After approval for database changes, apply [the migration](../supabase/migrations/20261222_safe_kb_sync.sql) after the hybrid search migration and before releasing the new scraper. The migration revokes anonymous reads. Signed-in retrieval retains external HTTPS records. Existing unverified local records are hidden until reindexed. Other legacy rows remain in storage for operator review. No migration step deletes old private notes. Remove confirmed private rows separately only after explicit approval.
3. After seeding approval, preview the selection offline, then run the full approved sync. Provide `SUPABASE_URL` (or `VITE_SUPABASE_URL`), `SUPABASE_SERVICE_ROLE_KEY` and `OPENROUTER_API_KEY` using server secrets or a protected local environment. Never put privileged keys into client-prefixed settings.

```sh
npm run seed-kb -- --dry-run
npm run seed-kb
```

The preview only lists eligible files and chunk counts. A real sync compares the database inventory with fingerprints of model, source, route, titles and chunk contents. It skips unchanged sources, validates batches of up to 32 embeddings and commits all local changes together. The initial sync can be much larger than later incremental runs. If the server rejects the request, inspect the inventory before retrying. A single document can be refreshed using `npm run seed-kb -- --file=firstissue-doc/getting-started/first-steps.md`. This never prunes other documents. A scope-wide refresh prunes only retired managed paths in that scope. The scraper replaces each external URL independently.

4. Verify URL counts against the baseline, check `public.kb_source_inventory` for entries marked `review`, test signed-in FirstMate search, and verify anonymous access is denied. Keep the migration in place if a sync fails. Investigate the cause before retrying.
5. Obtain approval for recurring runs. Configure the GitHub environment `firstmate-kb` with the required secrets (`VITE_SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `OPENROUTER_API_KEY`). Limit deployments to protected main and configure reviewers if each run requires approval. Set repository variable `FIRSTMATE_KB_SYNC_ENABLED` to `true` only after verification. The [workflow](../.github/workflows/sync-kb-docs.yml) runs validation without secrets and syncs only contribution guides on qualifying pushes to main or manual dispatch from main. General documentation changes require a separately approved sync. Disable the variable to pause future guide syncs. The existing weekly external scraper has a separate schedule.
