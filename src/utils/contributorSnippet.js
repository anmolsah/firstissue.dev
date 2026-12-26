/**
 * Builds the contributors.json entry shown on the Contribution Book page.
 *
 * Values are serialized with JSON.stringify so names and messages containing
 * quotes, backslashes, control characters or Unicode always produce valid
 * JSON. The result is indented by two spaces so it can be pasted straight into
 * the array in src/data/contributors.json.
 */
export const DEFAULT_CONTRIBUTOR_NAME = "Your Name";
export const DEFAULT_CONTRIBUTOR_MESSAGE = "Hello Open Source!";

export function createPreviewContributorId(now = Date.now()) {
  return now.toString().slice(-4);
}

export function buildContributorEntry({ id, name, github, message, joinedAt }) {
  return {
    id,
    name: (name || "").trim() || DEFAULT_CONTRIBUTOR_NAME,
    github,
    avatar: `https://github.com/${github}.png`,
    role: "Contributor",
    message: (message || "").trim() || DEFAULT_CONTRIBUTOR_MESSAGE,
    joinedAt,
    branch: "center",
  };
}

export function buildContributorSnippet(fields) {
  return JSON.stringify(buildContributorEntry(fields), null, 2)
    .split("\n")
    .map((line) => `  ${line}`)
    .join("\n");
}
