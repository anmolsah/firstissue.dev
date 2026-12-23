import { readFileSync, writeFileSync } from "node:fs";

const readme = new URL("../README.md", import.meta.url);
const data = new URL("../src/data/contributors.json", import.meta.url);
const contributors = JSON.parse(readFileSync(data, "utf8"));
const markdown = readFileSync(readme, "utf8");
const block = /<!-- contributors:start -->[\s\S]*?<!-- contributors:end -->/;
if (!block.test(markdown)) throw new Error("Missing README contributor markers");

// Only use GitHub handles in the generated HTML, never contributor-supplied URLs.
const handles = new Set();
const avatars = [];
for (const { github } of contributors) {
  if (!/^[a-z0-9][a-z0-9-]{0,38}$/i.test(github ?? "")) continue;
  const key = github.toLowerCase();
  if (handles.has(key)) continue;
  handles.add(key);
  avatars.push(
    `  <a href="https://github.com/${github}"><img src="https://github.com/${github}.png?size=96" width="48" height="48" alt="@${github}" title="@${github}"></a>`,
  );
}
if (!avatars.length) throw new Error("No contributor handles found");

const section = [
  "<!-- contributors:start -->",
  "<p>",
  ...avatars,
  "</p>",
  "<!-- contributors:end -->",
].join(markdown.includes("\r\n") ? "\r\n" : "\n");
const updated = markdown.replace(block, section);
if (markdown !== updated) writeFileSync(readme, updated);
