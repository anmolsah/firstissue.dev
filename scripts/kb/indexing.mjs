import { createHash } from 'node:crypto';
import { isGuide, publicDocs } from './catalog.mjs';

const model = 'openai/text-embedding-3-small';

export function parseOptions(args) {
  const options = {};
  for (const arg of args) {
    if (arg === '--dry-run') options.dryRun = true;
    else if (arg === '--only-contribution-docs') options.guidesOnly = true;
    else if (arg.startsWith('--file=') && !options.file && arg.length > 7) options.file = arg.slice(7).replaceAll('\\', '/');
    else throw new Error('Expected --dry-run, --only-contribution-docs or --file=<approved repository path>');
  }
  return options;
}

// Split at headings outside code blocks. Limit UTF-8 bytes even for long tables
// and unbroken lines so a single chunk always fits the embedding model.
export function splitText(content, limit = 6000) {
  const parts = [];
  let text = '', bytes = 0;
  for (const char of content) {
    const n = Buffer.byteLength(char);
    if (bytes + n > limit) {
      if (text.trim()) parts.push(text.trim());
      text = '';
      bytes = 0;
    }
    text += char;
    bytes += n;
  }
  if (text.trim()) parts.push(text.trim());
  return parts;
}

export function localDocument({ source, path, title, body }) {
  const chunks = [];
  let heading = title, lines = [], fenced = false;
  function flush() {
    for (const content of splitText(lines.join('\n'))) chunks.push({ title: heading, content });
    lines = [];
  }
  for (const line of body.split('\n')) {
    if (line.trimStart().startsWith('```')) fenced = !fenced;
    const match = !fenced && line.match(/^#{1,3}\s+(.+)/);
    if (match) {
      flush();
      heading = title + ' — ' + match[1].trim();
    }
    lines.push(line);
  }
  flush();
  return documentRecord(source, path, chunks);
}

export function documentRecord(source, path, chunks) {
  if (!chunks.length) throw new Error('Refusing to publish an empty document');
  const digest = createHash('sha256').update(JSON.stringify([model, source, path, chunks])).digest('hex');
  return { source, path, digest, chunks };
}

export function planChanges(documents, inventory, { guidesOnly, file } = {}) {
  const previous = new Map(inventory.map(row => [row.source, row]));
  const keep = new Set(documents.map(d => d.source));
  if (!documents.length || (file && (documents.length !== 1 || !keep.has(file)))) throw new Error('Invalid sync scope');
  const changed = documents.filter(d => {
    if (!isGuide(d.source) && (guidesOnly || !publicDocs.has(d.source))) throw new Error('Unapproved source');
    const old = previous.get(d.source);
    return old?.digest !== d.digest || old.chunk_count !== d.chunks.length;
  });
  // Never infer ownership of arbitrary old basenames. Only prune sources
  // previously managed by this pipeline, and only on a full scope refresh.
  const remove = file ? [] : inventory.filter(row => row.managed && !keep.has(row.source)
    && (isGuide(row.source) || (!guidesOnly && /^docs\/[\w-]+\.md$/.test(row.source)))).map(r => r.source);
  return { changed, remove };
}

export async function embedBatch(input, key, request = fetch) {
  const response = await request('https://openrouter.ai/api/v1/embeddings', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json', 'HTTP-Referer': 'https://firstissue.dev' },
    body: JSON.stringify({ model, input }),
    signal: AbortSignal.timeout(60000),
  });
  if (!response.ok) throw new Error('Embedding request failed with status ' + response.status);
  const { data } = await response.json();
  if (!Array.isArray(data) || data.length !== input.length) throw new Error('Incomplete embedding batch');
  const vectors = Array(input.length);
  for (const { index, embedding } of data) {
    if (!Number.isInteger(index) || index < 0 || index >= input.length || vectors[index]
        || !Array.isArray(embedding) || embedding.length !== 1536 || !embedding.every(Number.isFinite)
        || !embedding.some(v => v !== 0)) throw new Error('Invalid embedding batch');
    vectors[index] = embedding;
  }
  return vectors;
}

export async function prepareDocuments(docs, key, request) {
  const chunks = docs.flatMap(d => d.chunks);
  const prepared = [];
  for (let i = 0; i < chunks.length; i += 32) {
    const batch = chunks.slice(i, i + 32);
    const vectors = await embedBatch(batch.map(c => c.content), key, request);
    batch.forEach((chunk, j) => prepared.push({ ...chunk, embedding: vectors[j] }));
  }
  let offset = 0;
  return docs.map(doc => {
    const start = offset;
    offset += doc.chunks.length;
    return { ...doc, chunks: prepared.slice(start, offset) };
  });
}
