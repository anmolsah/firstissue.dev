import { setTimeout as delay } from 'node:timers/promises';

// Only an upstream document can be missing. API failures from the embedding
// provider or database must never be classified as retired documentation.
export class MissingDocument extends Error {}

export async function fetchSource(target, request = fetch, pause = delay) {
  const github = target.type === 'github-docs';
  const url = github
    ? 'https://docs.github.com/api/article/body?pathname=' + new URL(target.url).pathname
    : target.url;
  const headers = { 'User-Agent': 'FirstIssueScraper/1.0 (https://firstissue.dev; bot)' };
  if (github) headers.Accept = 'text/markdown, text/plain, */*';

  for (let attempt = 0; ; attempt++) {
    let response;
    try {
      response = await request(url, { headers, signal: AbortSignal.timeout(20000) });
      if (response.ok) {
        const body = await response.text();
        if (!body.trim()) throw new Error('Empty document');
        if ((github || ['raw-md', 'gitlab-md', 'rst'].includes(target.type))
            && /^\s*(?:<!doctype html|<html\b)/i.test(body)) {
          throw new Error('Expected documentation text but received HTML');
        }
        return body;
      }
    } catch (error) {
      if (attempt >= 2 || !(error instanceof TypeError || error.name === 'TimeoutError')) throw error;
      await pause(1000 * 2 ** attempt);
      continue;
    }
    await response.body?.cancel();
    const status = response.status;
    if (status === 404 || status === 410) throw new MissingDocument(`HTTP ${status}`);
    if (attempt >= 2 || (status !== 429 && status !== 408 && status < 500)) {
      throw new Error(`Source HTTP ${status}`);
    }
    const retryAfter = Number(response.headers.get('retry-after'));
    if (retryAfter > 60) throw new Error(`Source HTTP ${status}, retry later`);
    await pause(1000 * Math.max(retryAfter || 0, 2 ** attempt));
  }
}

export function summarizeRun({ updated, unchanged, missing, failed, chunks }) {
  const total = updated + unchanged + missing + failed;
  // Keep isolated retired URLs visible without treating a widespread outage
  // as a successful sync. Database and embedding failures always fail the job.
  const fatal = failed > 0 || updated + unchanged === 0 || missing > Math.max(1, total * 0.1);
  const summary = `${total} pages checked, ${updated} updated, ${unchanged} unchanged, ${missing} missing, ${failed} failed. ${chunks} chunks indexed.`;
  return { fatal, summary };
}
