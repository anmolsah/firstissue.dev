import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { parseFrontmatter } from '../../src/utils/docMarkdownParser.js';

const root = fileURLToPath(new URL('../../', import.meta.url));
export const publicDocs = new Set([
  'docs/ADVANCED_GIT_WORKFLOWS.md',
  'docs/COMMUNITY_BEST_PRACTICES.md',
  'docs/CONTRIBUTING.md',
  'docs/LICENSES_AND_GOVERNANCE.md',
  'docs/OPEN_SOURCE_PROGRAMS_GUIDE.md',
  'docs/STUDENT_GUIDE.md',
]);

// Match the public routes in src/data/docContent.js. Never follow worktree
// symlinks or read local edits, untracked files, templates or private notes.
export function isGuide(source) {
  return /^firstissue-doc\/[a-z0-9-]+\/[a-z0-9-]+\.md$/.test(source)
    && !source.includes('\n')
    && !source.endsWith('/readme.md');
}

export function readCatalog({ guidesOnly = false, file } = {}, cwd = root) {
  const git = (args, input) => execFileSync('git', args, { cwd, input, maxBuffer: 32 * 1024 * 1024 });
  const tree = git(['ls-tree', '-rz', 'HEAD', '--', 'firstissue-doc/', 'docs/']);
  const selected = [];
  for (const row of tree.toString().split('\0').filter(Boolean)) {
    const separator = row.indexOf('\t');
    const header = row.slice(0, separator);
    const source = row.slice(separator + 1);
    if (!isGuide(source) && (guidesOnly || !publicDocs.has(source))) continue;
    if (file !== undefined && file !== source) continue;
    const [mode, type, id] = header.split(' ');
    if (!/^100(644|755)$/.test(mode) || type !== 'blob') throw new Error('Unsafe Git entry in guide catalog');
    selected.push({ source, id });
  }
  if (file !== undefined && selected.length !== 1) throw new Error('File is outside the approved committed catalog');
  if (file === undefined && !selected.some(d => isGuide(d.source))) throw new Error('Empty guide catalog');
  const blobs = git(['cat-file', '--batch'], selected.map(d => d.id + '\n').join(''));
  let offset = 0;
  return selected.map(({ source, id }) => {
    const end = blobs.indexOf(10, offset);
    const [oid, type, size] = blobs.toString('utf8', offset, end).split(' ');
    if (oid !== id || type !== 'blob' || !/^\d+$/.test(size)) throw new Error('Incomplete Git snapshot');
    offset = end + 1 + Number(size);
    if (blobs[offset] !== 10) throw new Error('Truncated Git snapshot');
    const raw = blobs.toString('utf8', end + 1, offset++);
    const { meta, body } = parseFrontmatter(raw);
    const guide = isGuide(source);
    if (!body.trim() || (guide && !meta.title?.trim())) throw new Error(`Missing title or body in ${source}`);
    return {
      source, title: meta.title || source.slice(5, -3), description: meta.description || '',
      path: guide ? source.replace('firstissue-doc/', '/docs/').slice(0, -3) : source,
      body: body.trim(),
    };
  });
}
