import { documentRecord } from './indexing.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { TARGETS, parseSource, buildExternalDocument, withProtectedSections, refreshSources } from '../scrape_docs.js';
import { externalGuides } from './external-guides.mjs';
import { fetchSource, MissingDocument, TemporarySourceError, summarizeRun } from './source-fetch.mjs';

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

const gitlab = TARGETS.filter(t => new URL(t.url).hostname === 'gitlab.com');
const codeberg = TARGETS.find(t => new URL(t.url).hostname === 'codeberg.org');
const article = '# Setup\n\n' + 'Install the project and run the tests. '.repeat(4);
const page = id => ({ type: 'raw-md', url: 'https://example.org/' + id });

function simulation(request) {
  let clock = 0;
  const saved = [];
  const warnings = [];
  return {
    request, saved, warnings, previous: new Map(), pins: [],
    now: () => clock,
    pause(ms) { clock += ms; },
    save(doc, old) { saved.push({ doc, old }); },
    log: { log() {}, warn(message) { warnings.push(message); } },
  };
}

test('GitLab backs off for 10s then 20s, Codeberg alone gets the longer timeout', async t => {
  const timeouts = [];
  t.mock.method(AbortSignal, 'timeout', ms => {
    timeouts.push(ms);
    return new AbortController().signal;
  });
  const waits = [];
  await assert.rejects(fetchSource(gitlab[0], missing(429), ms => waits.push(ms)), TemporarySourceError);
  assert.deepEqual(waits, [10000, 20000]);
  await fetchSource(codeberg, async () => new Response(article));
  await fetchSource(target, async () => new Response(article));
  assert.deepEqual(timeouts, [20000, 20000, 20000, 60000, 20000]);
});

test('delayed pass respects HTTP-date cooldown across the host and never republishes healthy pages', async () => {
  const calls = [];
  const sim = simulation(async url => {
    calls.push([url, sim.now()]);
    if (calls.length === 1) {
      return new Response(null, { status: 429, headers: { 'Retry-After': new Date(90000).toUTCString() } });
    }
    return new Response(article);
  });
  const other = page('healthy');
  const result = await refreshSources([gitlab[0], gitlab[1], other], sim);
  assert.deepEqual(calls.map(c => c[0]), [gitlab[0].url, other.url, gitlab[0].url, gitlab[1].url]);
  assert.equal(calls[2][1], 90000);
  assert.equal(result.counts.recovered, 2);
  assert.equal(new Set(sim.saved.map(s => s.doc.source)).size, 3);
  assert.equal(sim.saved.length, 3);
  assert.equal(result.fatal, false);
});

test('a long Retry-After never triggers an early request or an unbounded wait', async () => {
  let calls = 0;
  const sim = simulation(async () => {
    calls++;
    return new Response(null, { status: 429, headers: { 'Retry-After': '86400' } });
  });
  const result = await refreshSources(gitlab.slice(0, 2), sim);
  assert.equal(calls, 1);
  assert.equal(sim.now(), 63000);
  assert.equal(sim.saved.length, 0);
  assert.equal(result.counts.temporary, 2);
  assert.equal(result.fatal, true);
});

test('372-page replay preserves nine throttled GitLab pages and one Codeberg timeout', async () => {
  const targets = [...Array.from({ length: 362 }, (_, i) => page(i)), ...gitlab.slice(0, 9), codeberg];
  const calls = new Map();
  const sim = simulation(async url => {
    calls.set(url, (calls.get(url) || 0) + 1);
    if (url === codeberg.url) throw new DOMException('Timed out', 'TimeoutError');
    if (url.startsWith('https://gitlab.com/')) return new Response(null, { status: 429 });
    return new Response(article);
  });
  for (const item of targets) {
    const doc = buildExternalDocument(item, article);
    sim.previous.set(item.url, { digest: doc.digest, chunk_count: doc.chunks.length });
  }
  const changed = targets[0].url;
  sim.previous.get(changed).digest = 'old';
  const result = await refreshSources(targets, sim);
  assert.equal(result.fatal, false);
  assert.match(result.summary, /372 pages checked, 1 updated, 361 unchanged, 0 missing, 10 failed/);
  assert.equal(result.counts.temporary, 10);
  assert.equal(sim.warnings.length, 10);
  assert.deepEqual(sim.saved.map(s => s.doc.source), [changed]);
  assert.equal(calls.get(codeberg.url), 4);
  assert.equal(calls.size, 372);
  for (const item of targets.slice(0, 362)) assert.equal(calls.get(item.url), 1);
});

test('recovered documents keep protected content and compare against the original inventory', async () => {
  const item = page('pinned');
  const pin = { source: item.url, title: 'Old example', content: 'Keep this example', position_index: 1 };
  const old = { digest: 'old', chunk_count: 1 };
  for (const unchanged of [true, false]) {
    let calls = 0;
    const sim = simulation(async () => ++calls <= 3 ? new Response(null, { status: 503 }) : new Response(article));
    sim.pins = [pin];
    const doc = withProtectedSections(buildExternalDocument(item, article), sim.pins);
    sim.previous.set(item.url, unchanged ? { digest: doc.digest, chunk_count: doc.chunks.length } : old);
    const result = await refreshSources([item], sim);
    assert.equal(result.counts.recovered, 1);
    assert.equal(result.counts.failed, 0);
    assert.equal(result.counts.unchanged, Number(unchanged));
    assert.equal(doc.chunks.at(-1).content, pin.content);
    assert.deepEqual(sim.saved, unchanged ? [] : [{ doc, old }]);
  }
});

test('permanent failures and indexing errors stop immediately, even when they look temporary', async () => {
  for (const response of [missing(403), async () => new Response('too short')]) {
    const sim = simulation(response);
    await assert.rejects(refreshSources([page(1), page(2)], sim), /403|Insufficient/);
    assert.equal(sim.now(), 0);
    assert.equal(sim.saved.length, 0);
  }
  for (const message of ['Embedding request failed with status 429', 'KB transaction failed', 'Protected knowledge missing']) {
    let calls = 0;
    const sim = simulation(async () => { calls++; return new Response(article); });
    sim.save = () => { throw new TemporarySourceError(message); };
    await assert.rejects(refreshSources([page(1), page(2)], sim), error => error.message.includes(message));
    assert.equal(calls, 1);
    assert.equal(sim.warnings.length, 0);
  }
});

test('strictly below 5% warns, exactly 5% and above fail without rounding', () => {
  const outcome = (failed, total) => summarizeRun({
    updated: 0, unchanged: total - failed, failed, temporary: failed, missing: 0, chunks: 0,
  }).fatal;
  assert.equal(outcome(18, 372), false);
  assert.equal(outcome(19, 372), true);
  assert.equal(outcome(1, 20), true);
  assert.equal(outcome(1, 21), false);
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
