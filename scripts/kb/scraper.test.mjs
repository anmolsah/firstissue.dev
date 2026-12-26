import { documentRecord } from './indexing.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { TARGETS, parseSource, buildExternalDocument, withProtectedSections } from '../scrape_docs.js';
import { externalGuides } from './external-guides.mjs';
import { fetchSource, MissingDocument, summarizeRun } from './source-fetch.mjs';

const target = TARGETS.find(t => t.url.endsWith('/git-basics/set-up-git'));
const missing = status => async () => new Response(null, { status });
const noDelay = async () => {};

test('the catalog contains unique HTTPS sources and uses the GitHub Markdown API', async () => {
  assert.ok(TARGETS.length >= 115);
  assert.equal(new Set(TARGETS.map(t => t.url)).size, TARGETS.length);
  assert.ok(TARGETS.every(t => t.url.startsWith('https://')));
  const body = await fetchSource(target, async url => {
    assert.equal(url, 'https://docs.github.com/api/article/body?pathname=/en/get-started/git-basics/set-up-git');
    return new Response('# Set up Git\n\n## Configuration\n\nConfigure Git.');
  });
  assert.equal(parseSource(target, body).length, 2);
});

test('retired pages are distinct from denied access, invalid documents and exhausted retries', async () => {
  for (const status of [404, 410]) {
    await assert.rejects(fetchSource(target, missing(status)), MissingDocument);
  }
  for (const status of [401, 403, 429, 503]) {
    await assert.rejects(fetchSource(target, missing(status), noDelay), e =>
      !(e instanceof MissingDocument) && e.message.includes(String(status)));
  }
  await assert.rejects(fetchSource(target, async () => new Response('<!doctype html><html>Login')), /HTML/);
  await assert.rejects(fetchSource(target, async () => new Response('  ')), /Empty/);
});

test('a transient outage recovers and respects retry-after', async () => {
  const waits = [];
  const replies = [
    new Response(null, { status: 503 }),
    new Response(null, { status: 429, headers: { 'Retry-After': '5' } }),
    new Response('Recovered'),
  ];
  assert.equal(await fetchSource(target, async () => replies.shift(), ms => waits.push(ms)), 'Recovered');
  assert.deepEqual(waits, [1000, 5000]);
});

test('Python sections are separated and Google guide metadata stays out of the index', () => {
  const python = TARGETS.find(t => t.url.endsWith('pull-request-lifecycle.rst'));
  const parts = parseSource(python, '.. _patch:\n\n=====\nTitle\n=====\n\nHello\n\nReview\n------\n\nThanks');
  assert.equal(parts.length, 2);
  assert.match(parts[1].title, /Review/);
  const guides = TARGETS.filter(t => t.url.includes('/google/gsocguides/master/pages/student/'));
  assert.equal(guides.length, 3);
  for (const guide of guides) {
    assert.equal(parseSource(guide, '---\nsidebar: student\n---\nGet started')[0].content, 'Get started');
  }
});

test('isolated missing pages warn, widespread losses and indexing failures fail', () => {
  const counts = { updated: 103, unchanged: 11, missing: 1, failed: 0, chunks: 1057 };
  const result = summarizeRun(counts);
  assert.equal(result.fatal, false);
  assert.match(result.summary, /115 pages checked, 103 updated, 11 unchanged, 1 missing, 0 failed/);
  assert.equal(summarizeRun({ ...counts, failed: 1 }).fatal, true);
  assert.equal(summarizeRun({ ...counts, unchanged: 0, missing: 12 }).fatal, true);
  assert.equal(summarizeRun({ ...counts, unchanged: 0, updated: 0 }).fatal, true);
});

test('the reviewed expansion covers coding, setup, collaboration and contributor articles', () => {
  assert.ok(externalGuides.length >= 200);
  const hosts = new Set(['github.blog', 'opensource.com', 'git-scm.com', 'go.dev', 'doc.rust-lang.org', 'docs.github.com',
    'raw.githubusercontent.com', 'cli.github.com']);
  for (const t of externalGuides) {
    const url = new URL(t.url);
    assert.ok(hosts.has(url.hostname));
    assert.equal(url.username + url.password + url.port + url.search + url.hash, '');
    assert.ok(TARGETS.includes(t));
  }
  for (const key of ['git-config', 'gh_pr_checks', 'reviewer/comments', 'npm-ci', 'pull-requests',
    'typescript', 'react', 'pytest', 'using_promises', 'perfect-pull-request']) {
    assert.ok(externalGuides.some(t => t.url.toLowerCase().includes(key)), key);
  }
});

test('Git and CLI pages exclude navigation, scripts and footer even without a closing main tag', () => {
  for (const type of ['git-scm', 'git-book', 'gh-cli']) {
    const opening = type === 'gh-cli' ? '<main id="main">' : '<div id="main" data-pagefind-body>';
    const input = '<title>Reference</title><h2>Contents</h2>Noise' + opening +
      '<h2>Setup</h2><script>Noise</script><pre><code>git status</code></pre><footer>Noise</footer>';
    const chunks = parseSource({type}, input);
    assert.equal(chunks.length, 1);
    assert.match(chunks[0].content, /git status/);
    assert.doesNotMatch(chunks[0].content, /Noise/);
    assert.throws(() => parseSource({type}, '<title>Sign in</title>'), /Missing/);
  }
});

test('article citations retain byline and exclude comments and unrelated page content', () => {
  for (const [host, marker] of [['github.blog','markdown-body'], ['opensource.com','field--name-body']]) {
    const t = {type:'article', url:'https://' + host + '/example'};
    const body = '<meta name="author" content="Author"><h1>Title</h1><div class="' + marker + '">' +
      '<div><p>Start</p></div><h2>Review</h2><p>' + 'Check the tests. '.repeat(12) + '</p></div><p>Comments</p>';
    const doc = buildExternalDocument(t, body);
    assert.equal(doc.chunks.length, 2);
    assert.ok(doc.chunks.every(c => c.title.includes('Author') && c.title.includes(host)));
    assert.doesNotMatch(JSON.stringify(doc), /Comments/);
    assert.throws(() => buildExternalDocument(t, body.slice(0, -30)), /Incomplete/);
  }
});

test('source examples containing Markdown headings stay intact', () => {
  const body = ['---', 'title: setup', '---', '## Install', '```sh', '## This is a comment',
    'npm ci', '```', '## Run', 'npm test'].join('\n');
  const chunks = parseSource({type:'raw-md',url:'https://example.org/setup.md'}, body);
  assert.equal(chunks.length, 2);
  assert.match(chunks[0].content, /comment\nnpm ci/);
  assert.doesNotMatch(chunks[0].content, /title:/);
});

test('reviewed sections survive heading collisions and remain stable across refreshes', () => {
  const source = 'https://example.org/reference';
  const current = { title: 'Examples', content: 'New upstream examples' };
  const first = { title: 'Examples', content: 'Previous examples' };
  const second = { title: 'Resolution', content: 'Conflict resolution steps' };
  const pins = [
    { source, ...second, position_index: 2 },
    { source, ...first, position_index: 1 },
    { source, ...second, position_index: 2 },
    { source: source + '-other', title: 'Wrong URL', content: 'Unrelated' },
  ];
  const fresh = documentRecord(source, source, [current]);
  const expected = documentRecord(source, source, [current, first, second]);
  assert.deepEqual(withProtectedSections(fresh, pins), expected);
  assert.deepEqual(withProtectedSections(expected, pins), expected);
  assert.deepEqual(withProtectedSections(fresh, []), fresh);
  const restored = documentRecord(source, source, [current, { ...first, title: 'Restored' }, second]);
  assert.deepEqual(withProtectedSections(restored, pins), restored);
});
