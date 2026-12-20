import { readFileSync, writeFileSync } from 'node:fs';
import { readCatalog } from './kb/catalog.mjs';

const guides = readCatalog({ guidesOnly: true });
const origin = 'https://firstissue.dev';
const index = guides.map(({ title, description, path }) => {
  const label = title.replace(/[[\]]/g, '\\$&');
  return `- [${label}](${origin}${path})${description ? ' — ' + description : ''}`;
}).join('\n');
const articles = guides.map(({ title, path, body }) => {
  const markdown = body.replace(/\]\(\/(?!\/)/g, `](${origin}/`)
    .replace(/[ \t]+$/gm, '')
    // Indent example conflict markers in the Git troubleshooting tutorial.
    .replace(/^(<{7}|={7}|>{7})/gm, ' $1');
  return `## ${title}\n\n[Read this guide](${origin}${path})\n\n${markdown}`;
}).join('\n\n---\n\n');

for (const [name, section] of [['llms', index], ['llms-full', articles]]) {
  const template = readFileSync(new URL(`./kb/${name}.md`, import.meta.url), 'utf8').replaceAll('\r\n', '\n');
  const result = template.replace('<!-- GUIDES -->', () => section);
  writeFileSync(new URL(`../public/${name}.txt`, import.meta.url), result.trimEnd() + '\n');
}
console.log(`Published ${guides.length} committed guides in both public AI files.`);
