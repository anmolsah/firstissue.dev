import { scoreAndDiversifyIssues, type IssueDiscoveryIntent, type MatchedIssueCard } from "./ragHelpers.ts";
import { unsafeTopic } from "./firstMateScope.ts";

type Source = MatchedIssueCard["source_type"];
type Directory = Exclude<Source, "github" | "trending">;
type LiveSearch = (query: string, source: Source, token: string, sort: "updated" | "reactions-+1",
  limit: number, language: string | null) => Promise<MatchedIssueCard[]>;

const directories = ["community", "trusted", "startup"] as const;
const slug = /^[\w-]+\/[\w.-]+$/;
const easyLabel = /good[- ]first|first[- ]timer|beginner|starter|easy|newcomer|low[- ]hanging|help wanted/i;
const docs = /\b(?:docs?|documentation|readme|translation|typo|markdown)\b/i;

function relevant(issue: MatchedIssueCard, intent: IssueDiscoveryIntent) {
  const repo = issue.repo_full_name;
  if (!slug.test(repo) || !issue.issue_number || issue.issue_number < 1 ||
      issue.issue_url.toLowerCase() !== "https://github.com/" + repo.toLowerCase() + "/issues/" + issue.issue_number ||
      unsafeTopic([repo, issue.title, issue.body_snippet, ...issue.labels].join(" "))) return false;
  if (intent.languages.length && !intent.languages.some(l => l.toLowerCase() === issue.language?.toLowerCase())) return false;
  const tags = issue.labels.join(" ");
  if (intent.topicKeywords.includes("docs")) return docs.test(tags + " " + issue.title);
  return !intent.beginnerOnly || easyLabel.test(tags) || docs.test(tags);
}

// Rank within sources first so a single large index cannot crowd out other feeds.
export function selectIssues(rows: MatchedIssueCard[], intent: IssueDiscoveryIntent, exclude: Set<string>) {
  const eligible = rows.filter(issue => (intent.sourceFilter === "all" || intent.sourceFilter === issue.source_type)
    && relevant(issue, intent) && !exclude.has(issue.issue_url.toLowerCase()));
  const ranked = scoreAndDiversifyIssues(eligible, intent, eligible.length);
  const selected: MatchedIssueCard[] = [];
  const seen = new Set<string>();
  const sources = new Set<Source>();
  for (const uniqueSource of [true, false]) {
    for (const issue of ranked) {
      const key = issue.issue_url.toLowerCase();
      if (seen.has(key) || (uniqueSource && sources.has(issue.source_type))) continue;
      selected.push(issue);
      seen.add(key);
      sources.add(issue.source_type);
      if (selected.length === 6) return selected;
    }
  }
  return selected;
}

async function directoryFilter(db: any, source: Directory, language: string | null) {
  if (source === "startup") {
    const { data, error } = await db.from("startup_orgs").select("github_name").eq("is_active", true)
      .order("stars", { ascending: false }).limit(6);
    if (error) throw error;
    return (data || []).map((r: any) => r.github_name).filter((n: string) => n && /^[\w-]+$/.test(n))
      .map((n: string) => "org:" + n).join(" ");
  }
  let query = source === "community"
    ? db.from("community_projects").select("repo_full_name").eq("status", "approved")
    : db.from("trusted_repos").select("github_url,organization,name").eq("is_active", true);
  if (language) query = query.ilike("language", language);
  const { data, error } = await query.order("stars", { ascending: false }).limit(8);
  if (error) throw error;
  const names = (data || []).map((r: any) => r.repo_full_name ||
    r.github_url?.replace(/^https:\/\/github.com\//i, "").replace(/\/$/, "") ||
    (r.organization && r.name && r.organization + "/" + r.name));
  return names.filter((n: string) => n && slug.test(n)).slice(0, 4).map((n: string) => "repo:" + n).join(" ");
}

export async function searchIssues(db: any, intent: IssueDiscoveryIntent, token: Promise<string>,
  live: LiveSearch, normalize: (row: any) => MatchedIssueCard, exclude: Set<string>) {
  const language = intent.languages[0] || null;
  const labels = intent.topicKeywords.includes("docs") ? ' label:"documentation","docs","good first issue"'
    : intent.beginnerOnly ? ' label:"good first issue","first-timers-only","beginner friendly","help wanted"' : "";
  const base = "is:issue is:open is:public archived:false no:assignee -linked:pr" + labels +
    (language ? ' language:"' + language + '"' : "");
  const since = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
  const partial = new Set<Source>();

  async function search(source: Source) {
    let indexed: MatchedIssueCard[] = [];
    if (source !== "github" && source !== "trending") {
      try {
        let query = db.from("indexed_issues")
          .select("id,source_type,issue_number,repo_full_name,issue_url,title,body,language,labels,comments_count,repo_stars,updated_at_upstream")
          .eq("is_open", true).eq("source_type", source);
        if (intent.languages.length) query = query.in("language", intent.languages);
        const { data, error } = await query.order("updated_at_upstream", { ascending: false }).limit(40);
        if (error) throw error;
        indexed = (data || []).map(normalize);
        if (selectIssues(indexed, intent, exclude).length >= (intent.sourceFilter === "all" ? 2 : 6)) return indexed;
      } catch {
        partial.add(source);
      }
    }
    try {
      const clause = source === "github" ? "" : source === "trending" ? "created:>=" + since :
        await directoryFilter(db, source, language);
      if (!clause && source !== "github") return indexed;
      const fresh = await live((base + " " + clause).trim(), source, await token,
        source === "trending" ? "reactions-+1" : "updated", 18, language);
      return [...fresh, ...indexed];
    } catch {
      partial.add(source);
      return indexed;
    }
  }

  const sources: Source[] = intent.sourceFilter === "all" ? [...directories, "trending", "github"] : [intent.sourceFilter];
  const groups = await Promise.all(sources.map(search));
  return { issues: selectIssues(groups.flat(), intent, exclude), partial: [...partial] };
}
