# FirstMate knowledge base release

## External documentation and articles

The weekly workflow reads the original public URLs in [the scraper](../scripts/scrape_docs.js) and the [expanded catalog](../scripts/kb/external-guides.mjs). It refreshes the retrieval index without changing the underlying chat model. FirstMate searches this index when users ask for guidance. Issue discovery still uses issue feeds.

To check public sources locally without Supabase, API keys or embedding calls, run one of these commands with Node 24.

```sh
npm run check:external-docs
npm run check:external-docs -- --new
npm run check:external-docs -- --types=article,manual --json
```

The checker fetches only catalog entries. It uses the same parsers and chunk limits as the indexer, waits between requests to each host and reports failed URLs. The optional JSON includes URL, category, character count, chunk count and fingerprint. It does not store article bodies. Review the source terms, topic, author attribution and parsed examples when expanding the list. Prefer current manuals for commands and use community articles for experience and examples.

The separate `npm run scrape-docs` command **spends embedding credits and writes to the configured database**. Use it only with approval. Its `--new` flag selects the expansion catalog, not an inventory comparison. Unchanged fingerprints skip embedding. A parser correction can also change an older page's fingerprint. The first full weekly refresh can therefore cost more than subsequent runs. Failed pages keep their last indexed version. Removing a URL from the list only stops future refreshes.

### Interpret a scheduled refresh

The scraper allows 60 seconds per Codeberg request and 20 seconds elsewhere. It retries temporary fetch errors twice. GitLab rate limits start with waits of 10 and 20 seconds. A longer `Retry-After` from the provider takes precedence.

If a provider stays throttled, the scraper can defer other pages on that host while it processes unrelated sites. After the first pass it waits 60 seconds and gives only deferred pages one more attempt. If a provider still requests more than 120 seconds of waiting, the page stays deferred until a future run. A retry never repeats a successful write or counts a URL twice.

- Check the Actions summary for recovered pages and remaining temporary failures. The log names each affected URL. Timeouts, network interruptions, HTTP 408, 429 and server errors can finish with warnings when fewer than 5% of selected URLs remain affected. With 372 URLs, 18 qualify for warnings and 19 fail the run.
- A 404 or 410 keeps the previous version and follows the separate missing-page policy. The run fails if nothing succeeded or missing pages exceed the greater of one page and 10% of the selection.
- Access denials, invalid articles, failed protection checks, embedding errors and database failures stop the refresh. Check the affected source or service before trying again. Successful earlier updates remain in place.

For offline verification, run `node --test scripts/kb/scraper.test.mjs`. The test suite simulates provider responses and writes without credentials or network requests.

### Preserve external knowledge during refreshes

Apply [20261229_preserve_external_kb.sql](../supabase/migrations/20261229_preserve_external_kb.sql) in SQL Editor after the safe sync migration and **before** releasing the scraper. The migration leaves current chunks untouched. The scraper stops before embedding if it cannot read the protected sections. Run this check as an operator immediately after installation.

```sql
select source, title, position_index
from public.kb_external_pins()
order by source, position_index;
```

On FirstIssue.dev expect two Git merge sections and one Git diff example. If any are missing, pause refreshes and recover the original passages from a trusted backup before proceeding. The fingerprints identify existing text and cannot recreate missing data. A fresh installation without those passages returns no rows.

The scraper adds missing protected text before calculating the final fingerprint. If upstream restores it, the text appears once. The database rejects a replacement that drops a protected passage, including calls from an older scraper. New scraper requests also check the previous fingerprint and chunk count under the per-URL lock. If another run changed the document, retry with a fresh inventory.

For other changed or removed passages, the external replacement function saves each distinct version of the text in `kb_private.external_history` in the same transaction as the update. Search uses only the current index. This archive excludes embeddings, local guides and private notes. It grows as upstream pages change. Monitor its size and keep independent database backups. Direct table edits outside the replacement function are outside this protection.

For recovery, an authorized database operator can look up the URL, title, content and archived timestamp in SQL Editor. Review the version for accuracy, merge approved passages with the current document and regenerate embeddings through the normal publishing path. To retain a recovered passage across later updates, add its URL and exact UTF-8 content hash to the protected list in a follow-up migration. Never restore over an entire source without comparing the current chunks.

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
