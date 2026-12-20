import process from 'node:process';
import { readCatalog } from './kb/catalog.mjs';
import { localDocument, parseOptions, planChanges, prepareDocuments } from './kb/indexing.mjs';
import { connectIndex, publish, readInventory } from './kb/store.mjs';

async function main() {
  const options = parseOptions(process.argv.slice(2));
  const documents = readCatalog(options).map(localDocument);
  if (options.dryRun) {
    for (const doc of documents) console.log(doc.source, doc.chunks.length, 'chunks');
    console.log('Offline preview only. No database comparison, requests or writes.');
    return;
  }
  const { client, key } = connectIndex();
  const inventory = await readInventory(client);
  const { changed, remove } = planChanges(documents, inventory, options);
  console.log(`${changed.length} documents to refresh, ${remove.length} retired sources to remove.`);
  if (!changed.length && !remove.length) return;

  // No database writes until every batch has been validated.
  const prepared = await prepareDocuments(changed, key);
  await publish(client, 'replace_local_kb', { p_documents: prepared, p_remove: remove });
  console.log('Local knowledge sync committed.');
}

main().catch(error => {
  console.error('Local knowledge sync failed.', error.message);
  process.exitCode = 1;
});
