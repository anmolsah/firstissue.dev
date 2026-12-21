import test from 'node:test';
import assert from 'node:assert/strict';
import { TARGETS, parseSource } from '../scrape_docs.js';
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
