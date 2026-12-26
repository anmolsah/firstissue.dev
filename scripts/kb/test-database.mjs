// Disposable PostgreSQL with pgvector. No environment variables or remote clients.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import process from 'node:process';

const require = createRequire(resolve(process.argv[2] || 'node_modules/.kb-sql-test', 'package.json'));
const { PGlite } = require('@electric-sql/pglite');
const { vector } = require('@electric-sql/pglite-pgvector');
const db = new PGlite({ extensions: { vector } });
const migration = name => readFile(new URL('../../supabase/migrations/' + name + '.sql', import.meta.url), 'utf8');
const sources = async () => (await db.query('select source from public.kb_chunks order by source')).rows.map(r => r.source);
const sync = (docs, remove = []) => db.query('select public.replace_local_kb($1::jsonb,$2::text[])', [JSON.stringify(docs), remove]);
const external = doc => db.query('select public.replace_external_kb($1::jsonb)', [JSON.stringify(doc)]);
const url = 'https://example.org/guide';
const source = 'firstissue-doc/git-commands/history.md';
const chunk = { title: 'History', content: 'History test', embedding: Array(1536).fill(0.01) };
const guide = { source, path: '/docs/git-commands/history', digest: 'b'.repeat(64), chunks: [chunk] };
const doc = { ...guide, source: 'docs/STUDENT_GUIDE.md', path: 'docs/STUDENT_GUIDE.md' };
try {
  await db.exec('create role anon; create role authenticated; create role service_role bypassrls;');
  await db.exec(await migration('20260527_create_kb_embeddings'));
  const hybrid = await migration('20261127_firstmate_rag_upgrades');
  const end = 'TO anon, authenticated, service_role;';
  await db.exec(hybrid.slice(0, hybrid.indexOf(end) + end.length));
  await db.exec(`
    grant select on kb_chunks to anon, authenticated;
    insert into kb_chunks(source,path,title,content) values
      ('${url}','${url}','External','Preserve'),
      ('private.md','docs/private.md','Private','Never show'),
      ('STUDENT_GUIDE.md','docs/STUDENT_GUIDE.md','Legacy','Old');
  `);
  await db.exec(await migration('20261222_safe_kb_sync'));
  await db.exec(await readFile(new URL('./audit-sources.sql', import.meta.url), 'utf8'));
  const preservation = await migration('20261229_preserve_external_kb');
  await db.exec(preservation);
  const history = async () => (await db.query('select content from kb_private.external_history order by content')).rows.map(r => r.content);
  const pins = async () => (await db.query('select * from public.kb_external_pins()')).rows;
  await db.exec('set role anon');
  await assert.rejects(history(), /permission denied/);
  await assert.rejects(pins(), /permission denied/);
  await assert.rejects(sources(), /permission denied/);
  await assert.rejects(db.query("select * from match_kb_chunks_hybrid('test',null)"), /permission denied/);
  await assert.rejects(db.query('select * from match_kb_chunks(null,0,1)'), /permission denied/);
  await db.exec('set role authenticated');
  assert.deepEqual(await sources(), [url]);
  await assert.rejects(history(), /permission denied/);
  await assert.rejects(pins(), /permission denied/);
  await assert.rejects(sync([guide]), /permission denied/);
  await assert.rejects(external({ ...guide, source: url }), /permission denied/);
  await assert.rejects(db.query('select * from kb_source_inventory'), /permission denied/);
  await db.exec('set role service_role');
  await sync([doc, guide]);
  assert.deepEqual(await sources(), [doc.source, source, url, 'private.md']);
  assert.equal((await db.query("select visibility from kb_source_inventory where source='private.md'")).rows[0].visibility, 'review');
  await assert.rejects(sync([{ ...guide, source: url }]), /Invalid local/);
  await assert.rejects(sync([], [url]), /non-local/);
  await assert.rejects(external(guide), /Invalid external/);
  const bad = { ...doc, chunks: [{ ...chunk, embedding: [1] }] };
  await assert.rejects(sync([bad], [source]), /dimensions/);
  await assert.rejects(external({ ...bad, source: url }), /dimensions/);
  assert.deepEqual(await sources(), [doc.source, source, url, 'private.md']);
  assert.equal((await db.query('select content from kb_chunks where source=$1', [url])).rows[0].content, 'Preserve');
  await db.exec('reset role');
  assert.deepEqual(await history(), []); // failed vector insertion rolled back the archive too
  await db.exec('set role service_role');
  await assert.rejects(history(), /permission denied/);
  await assert.rejects(external({ ...guide, source: url, expected_digest: null, expected_count: 0 }), /changed during/);
  await external({ ...guide, source: url, expected_digest: null, expected_count: 1 });
  await assert.rejects(external({ ...guide, source: url, expected_digest: null, expected_count: 1 }), /changed during/);
  await external({ ...guide, source: url, expected_digest: guide.digest, expected_count: 1 });
  await db.exec('reset role');
  assert.deepEqual(await history(), ['Preserve']);
  await db.exec('set role service_role');
  await db.exec('set role authenticated');
  assert.deepEqual(await sources(), [doc.source, source, url]);
  const results = await db.query("select source from match_kb_chunks_hybrid('history',null)");
  assert.equal(results.rows.length, 3);
  assert.equal((await db.query("select * from match_kb_chunks_hybrid('private',null)")).rows.length, 0);
  await db.exec('set role service_role');
  await sync([], [source]);
  assert.deepEqual(await sources(), [doc.source, url, 'private.md']);
  // Substitute a synthetic fingerprint in the disposable database only.
  await db.exec('reset role');
  const pinHash = (await db.query("select encode(sha256(convert_to('History test','UTF8')), 'hex') as hash")).rows[0].hash;
  await db.exec(preservation.replace(/'[a-f0-9]{64}'/, "'" + pinHash + "'"));
  await db.exec('set role service_role');
  const git = { ...guide, source: 'https://git-scm.com/docs/git-merge' };
  await external(git);
  assert.equal((await pins()).length, 1);
  const updated = { ...chunk, content: 'New examples' };
  await assert.rejects(external({ ...git, chunks: [updated] }), /protected knowledge/);
  await external({ ...git, chunks: [updated, chunk] });
  assert.equal((await pins()).length, 1);
  await external(git);
  await external({ ...git, chunks: [updated, chunk] });
  await external(git);
  await db.exec('reset role');
  assert.deepEqual(await history(), ['New examples', 'Preserve']);
  console.log('KB database tests passed for permissions, search, archival, stale writes, pins, isolation and rollback.');
} catch (error) {
  console.error(error.message, error.where || '', error.position || '', error.stack?.split('\n').slice(-3));
  process.exitCode = 1;
} finally {
  await db.close();
}
