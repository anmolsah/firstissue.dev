// Keep the repository-local issue number through the existing /explore OAuth return.
export function issuePath({ repo, number, from = "seo" }) {
  return "/explore?" + new URLSearchParams({ repo, issue: number, from });
}

export function parseIssueTarget(search) {
  const params = new URLSearchParams(search);
  const repo = params.get("repo") || "";
  const number = params.get("issue") || "";
  const from = params.get("from");
  if (!["seo", "firstmate"].includes(from) || !/^[\w-]+\/[\w.-]+$/.test(repo) ||
      /^\.{1,2}$/.test(repo.split("/")[1]) ||
      !/^[1-9]\d*$/.test(number) || !Number.isSafeInteger(Number(number))) return null;
  return { ...(from === "firstmate" && { source: from }), repo, number: Number(number), url: `https://github.com/${repo}/issues/${number}` };
}

function reconnectError() {
  return Object.assign(new Error("Reconnect your GitHub account to load this issue."), { reconnect: true });
}

export async function fetchExactIssue({ repo, number, url }, signal, githubToken) {
  if (!githubToken) throw reconnectError();
  const response = await fetch(`https://api.github.com/repos/${repo}/issues/${number}`, {
    signal,
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${githubToken}`,
    },
  });
  return readExactIssue({ number, url }, response);
}

export async function readExactIssue({ number, url }, response) {
  if (!response.ok) {
    if (response.status === 401) throw reconnectError();
    if (response.status === 404 || response.status === 410) {
      throw new Error("This issue is no longer publicly available.");
    }
    if (response.status === 403 || response.status === 429) {
      const retry = Number(response.headers.get("retry-after"));
      const exhausted = response.headers.get("x-ratelimit-remaining") === "0";
      const details = await response.json().catch(() => ({}));
      if (response.status === 403 && !exhausted && !retry && !/rate limit/i.test(details?.message)) {
        throw new Error("GitHub denied access to this issue. Check your repository permissions.");
      }
      const reset = exhausted ? Number(response.headers.get("x-ratelimit-reset")) * 1000 : 0;
      const retryAt = retry > 0 ? Date.now() + retry * 1000 : reset > Date.now() ? reset : Date.now() + 60000;
      throw Object.assign(new Error(`GitHub rate limit reached. Try again after ${new Date(retryAt).toLocaleTimeString()}.`), { retryAt });
    }
    throw new Error("Could not load this issue from GitHub. Please try again later.");
  }
  const issue = await response.json();
  if (issue.pull_request) throw new Error("This link points to a pull request, not an issue.");
  if (issue.number !== number || issue.html_url?.toLowerCase() !== url.toLowerCase()) {
    throw new Error("The issue has moved or is no longer available at this address.");
  }
  return issue;
}
