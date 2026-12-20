import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readCatalog, isGuide, publicDocs } from './catalog.mjs';
import { embedBatch, localDocument, parseOptions, planChanges, prepareDocuments, splitText } from './indexing.mjs';

const source = 'firstissue-doc/git-commands/history.md';
const guide = { source, path: '/docs/git-commands/history', title: 'History', body: '## Log\nUse git log' };
const doc = localDocument(guide);
const vector = n => Array(1536).fill(n);
const response = data => ({ ok: true, json: async () => ({ data }) });

test('only approved regular Git blobs are eligible, including in single-file mode', t => {
  const cwd = mkdtempSync(join(tmpdir(), 'firstmate-fixture-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const git = (...args) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();
  git('init', '-q');
  mkdirSync(join(cwd, 'firstissue-doc/git-commands'), { recursive: true });
  mkdirSync(join(cwd, 'docs'));
  writeFileSync(join(cwd, source), '---\ntitle: History\n---\nCommitted body');
  writeFileSync(join(cwd, 'docs/STUDENT_GUIDE.md'), 'Public');
  writeFileSync(join(cwd, 'docs/private.md'), 'Even tracked notes stay out');
  writeFileSync(join(cwd, '.gitignore'), 'docs/ignored.md\n');
  writeFileSync(join(cwd, 'docs/ignored.md'), 'Ignored');
  writeFileSync(join(cwd, 'firstissue-doc/_template.md'), 'Template');
  git('add', '.');
  const commit = () => git('-c','user.name=Test','-c','user.email=test@example.org','-c','commit.gpgsign=false','commit','-qm','Fixture');
  commit();
  writeFileSync(join(cwd, source), 'Private edit');
  writeFileSync(join(cwd, 'firstissue-doc/git-commands/local.md'), 'Untracked');
  assert.deepEqual(readCatalog({}, cwd).map(d => d.body), ['Public', 'Committed body']);
  assert.deepEqual(readCatalog({ guidesOnly: true }, cwd).map(d => d.source), [source]);
  assert.equal(readCatalog({ file: source }, cwd).length, 1);
  for (const file of ['docs/ignored.md', 'docs/private.md', '../outside.md', 'docs/../docs/STUDENT_GUIDE.md', 'firstissue-doc/git-commands/local.md']) {
    assert.throws(() => readCatalog({ file }, cwd), /outside/);
  }
  const blob = git('rev-parse', 'HEAD:docs/private.md');
  git('update-index','--add','--cacheinfo','120000,' + blob + ',' + source);
  commit();
  assert.throws(() => readCatalog({}, cwd), /Unsafe/);
});

test('both AI files cover every public article, excluding templates and general docs', () => {
  const guides = readCatalog({ guidesOnly: true });
  assert.ok(guides.length > 0);
  for (const name of ['llms', 'llms-full']) {
    const text = readFileSync(new URL(`../../public/${name}.txt`, import.meta.url), 'utf8');
    for (const article of guides) {
      assert.ok(text.includes('https://firstissue.dev' + article.path + ')'), article.path);
    }
    assert.doesNotMatch(text, /<!-- GUIDES -->|firstissue-growth-review\.md|firstissue-sponsor-outreach\.md/);
  }
  assert.ok(!isGuide('firstissue-doc/_template.md'));
  assert.ok(!isGuide('firstissue-doc/getting-started/README.md'));
  assert.ok(!publicDocs.has('docs/interview.md'));
});

test('file and contribution modes cannot prune other sources, even managed external URLs', () => {
  const args = parseOptions(['--only-contribution-docs', '--dry-run', '--file=' + source]);
  assert.deepEqual(args, { guidesOnly: true, dryRun: true, file: source });
  assert.throws(() => parseOptions(['--file=']));
  assert.throws(() => parseOptions(['--all']));
  const retired = 'firstissue-doc/getting-started/old.md';
  const inventory = [source, retired, 'https://example.org/docs', 'docs/retired.md', 'private.md'].map(name => ({
    source: name, digest: doc.digest, managed: true, chunk_count: 1,
  }));
  assert.deepEqual(planChanges([doc], inventory, args), { changed: [], remove: [] });
  assert.deepEqual(planChanges([doc], inventory, { guidesOnly: true }).remove, [retired]);
  assert.deepEqual(planChanges([doc], inventory).remove, [retired, 'docs/retired.md']);
  assert.equal(planChanges([localDocument({ ...guide, body: 'updated' })], inventory).changed.length, 1);
  assert.throws(() => planChanges([], inventory));
  assert.throws(() => planChanges([{ ...doc, source: 'docs/private.md' }], inventory));
});

test('preserves fenced headings and limits chunks by encoded size', () => {
  const result = localDocument({ ...guide, body: '## Example\n```sh\n# comment\n```\n## Next' });
  assert.equal(result.chunks.length, 2);
  const unicode = '🌱'.repeat(3001);
  const parts = splitText(unicode);
  assert.equal(parts.join(''), unicode);
  assert.ok(parts.every(part => Buffer.byteLength(part) <= 6000));
});

test('batching orders returned vectors by input index and rejects incomplete or invalid responses', async () => {
  const sizes = [];
  const fake = async (_, opts) => {
    const { input } = JSON.parse(opts.body);
    sizes.push(input.length);
    return response(input.map((_, index) => ({ index, embedding: vector(index + 1) })).reverse());
  };
  const result = await prepareDocuments(Array(33).fill(doc), 'fake', fake);
  assert.deepEqual(sizes, [32, 1]);
  assert.equal(result[31].chunks[0].embedding[0], 32);
  for (const bad of [[], [{ index: 1, embedding: vector(1) }], [{ index: 0, embedding: [1] }], [{ index: 0, embedding: vector(NaN) }]]) {
    await assert.rejects(embedBatch(['example'], 'fake', async () => response(bad)), /embedding batch/);
  }
  await assert.rejects(prepareDocuments(Array(33).fill(doc), 'fake', (url, opts) =>
    JSON.parse(opts.body).input.length === 1 ? { ok: false, status: 429 } : fake(url, opts)), /429/);
});
