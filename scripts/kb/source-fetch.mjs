import { setTimeout as delay } from 'node:timers/promises';

// Only an upstream document can be missing. API failures from the embedding
// provider or database must never be classified as retired documentation.
export class MissingDocument extends Error {}

// Only errors from fetching public documents can enter the delayed retry pass.
export class TemporarySourceError extends Error {
  constructor(message, retryAt = 0) {
    super(message);
    this.retryAt = retryAt;
  }
}

function retryAfterMs(value, now) {
  if (!value) return 0;
  if (/^\d+$/.test(value)) return Number(value) * 1000;
  const date = Date.parse(value);
  return Number.isFinite(date) ? Math.max(0, date - now) : 0;
}

export async function fetchSource(target, request = fetch, pause = delay, { retry = false, now = Date.now } = {}) {
  const github = target.type === 'github-docs';
  const host = new URL(target.url).hostname;
  const timeout = host === 'codeberg.org' ? 60000 : 20000;
  const lastAttempt = retry ? 0 : 2;
  const url = github
    ? 'https://docs.github.com/api/article/body?pathname=' + new URL(target.url).pathname
    : target.url;
  const headers = { 'User-Agent': 'FirstIssueScraper/1.0 (https://firstissue.dev; bot)' };
  if (github) headers.Accept = 'text/markdown, text/plain, */*';

  for (let attempt = 0; ; attempt++) {
    let response;
    try {
      response = await request(url, { headers, signal: AbortSignal.timeout(timeout) });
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
      if (!(error instanceof TypeError || error.name === 'TimeoutError' || error.name === 'AbortError')) throw error;
      if (attempt >= lastAttempt) throw new TemporarySourceError(error.message);
      await pause(1000 * 2 ** attempt);
      continue;
    }
    await response.body?.cancel();
    const status = response.status;
    if (status === 404 || status === 410) throw new MissingDocument(`HTTP ${status}`);
    if (status !== 429 && status !== 408 && status < 500) {
      throw new Error(`Source HTTP ${status}`);
    }
    const backoff = host === 'gitlab.com' && status === 429 ? 10000 : 1000;
    const time = now();
    const wait = Math.max(retryAfterMs(response.headers.get('retry-after'), time), backoff * 2 ** attempt);
    if (attempt >= lastAttempt || wait > 60000) {
      // Don't keep a throttled host busy while the other sources can progress.
      const retryAt = status === 429 || wait > 60000 || response.headers.has('retry-after') ? time + wait : 0;
      throw new TemporarySourceError(`Source HTTP ${status}`, retryAt);
    }
    await pause(wait);
  }
}

export function summarizeRun({ updated, unchanged, missing, failed, chunks, temporary = 0, recovered = 0 }) {
  const total = updated + unchanged + missing + failed;
  // Count each URL once. Only strictly less than 5% temporary failures may pass.
  const fatal = failed > temporary || temporary * 20 >= total ||
    updated + unchanged === 0 || missing > Math.max(1, total * 0.1);
  const summary = `${total} pages checked, ${updated} updated, ${unchanged} unchanged, ${missing} missing, ${failed} failed. ${chunks} chunks indexed. ` +
    `${recovered} recovered on the delayed pass. ${temporary} temporary failures remain.`;
  return { fatal, summary };
}
