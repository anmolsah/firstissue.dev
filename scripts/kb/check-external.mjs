// Public HTTP only. No database client, credentials, embedding provider or writes.
import { setTimeout as sleep } from 'node:timers/promises';
import { TARGETS, buildExternalDocument } from '../scrape_docs.js';
import { fetchSource } from './source-fetch.mjs';
import { externalGuides } from './external-guides.mjs';

const types = process.argv.find(a => a.startsWith('--types='))?.slice(8).split(',');
const categories = process.argv.find(a => a.startsWith('--categories='))?.slice(13).split(',');
const targets = (process.argv.includes('--new') ? externalGuides : TARGETS)
  .filter(t => !types || types.includes(t.type))
  .filter(t => !categories || categories.includes(t.category));
if (!targets.length) throw new Error('No matching public sources');
const groups = Object.groupBy(targets, t => new URL(t.url).hostname);
const results = [];
await Promise.all(Object.values(groups).map(async group => {
  for (const [i, target] of group.entries()) {
    if (i) await sleep(1500);
    try {
      const doc = buildExternalDocument(target, await fetchSource(target));
      const chars = doc.chunks.reduce((sum, c) => sum + c.content.length, 0);
      results.push({ url: target.url, category: target.category, parts: doc.chunks.length, chars, digest: doc.digest });
    } catch (error) {
      results.push({ url: target.url, error: error.message });
      console.error(target.url, error.message);
    }
  }
}));
const good = results.filter(r => !r.error);
console.log(JSON.stringify({
  checked: results.length, passed: good.length, failed: results.length - good.length,
  chunks: good.reduce((n, r) => n + r.parts, 0), characters: good.reduce((n, r) => n + r.chars, 0),
  categories: Object.fromEntries(Object.entries(Object.groupBy(good, r => r.category)).map(([k,v]) => [k,v.length])),
  ...(process.argv.includes('--json') && { results }),
}));
if (results.length !== good.length) process.exitCode = 1;
