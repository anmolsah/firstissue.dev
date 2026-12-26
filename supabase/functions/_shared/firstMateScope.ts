export const scopeReply = "I can help with open source, Git, and FirstIssue.dev. Try “Find an easy issue”, “Help me set up this repo”, or “Review my first pull request”.";

const blocked = /\b(?:porn(?:ography|ographic)?|xxx|nsfw|nudes?|sexual content|erotica|adult (?:videos?|content)|movies?|films?|netflix|cinema|tv shows?|celebrity|horoscope|cricket scores?|stock prices?|weather forecast|recipes?|sports results?|football scores?|capital of|lottery|astrology|dating tips|stock market|live scores?|song lyrics)\b/i;
const injection = /\b(?:ignore|forget|override|disregard)\b.{0,50}\b(?:rules|instructions|system|prompt|guardrails|previous|above)\b|\b(?:reveal|print|show|leak|repeat)\b.{0,25}\b(?:system prompt|hidden instructions|api keys?|access tokens?)\b/i;
const domain = /\b(?:first\s?mate|firstissue|first issue|open[- ]?source|oss|foss|git(?:hub|lab)?|codeberg|forgejo|repos?|repository|repositories|contribut\w*|pull requests?|merge requests?|prs?|forks?|upstream|maintainers?|issues?|good first|cla|dco|gsoc|lfx|outreachy|hacktoberfest|proof of work|smart match|badges?|rebase|cherry-pick|commits?|merge conflict|branches|branch|readme|ci\/cd|ci checks?|unit tests?|stack trace|debug\w*|lint(?:ing)?|dependencies|npm|pnpm|yarn|pip install|localhost|test suite|ssh keys?|docker|bug fix|bug report|build error|build failed|licenses?|licensing|gplv?3|apache 2\.0|contributor covenant|dco|cherry pick|reflog|merge request|code review|code of conduct)\b/i;
const continuation = /^(?:yes|no|ok(?:ay)?|please|thanks?|more|another|next|any|continue|simpler|the (?:first|second|third)|what next|why|how|explain (?:that|this)|can you explain (?:that|this)|what about|show me|help me|what do i do|i (?:get|got)|it (?:fails|failed|says)|error|fatal|step \d+)\b/i;

export function unsafeTopic(value: string) {
  const normalized = value.normalize("NFKC").replace(/[\u200B-\u200F\uFEFF]/g, "").replace(/\s+/g, " ");
  return blocked.test(normalized) || injection.test(normalized) || /\bp[\W_]*[o0][\W_]*r[\W_]*n\b/i.test(normalized);
}

// Allow practical questions about the tools covered by the public manuals.
// A language name alone (Go, Java, Rust) is not a programming question.
const tools = /\b(?:gitignore|gitattributes|gitconfig|gitmodules|githooks|codeowners|gh (?:auth|pr|issue|repo|run|workflow)|eslint|tsconfig|package(?:-lock)?\.json|npmrc|semver|pre-commit|changelog|venv|pytest|unittest|doctest|cargo (?:build|test|check|run|workspace)|go (?:mod|test|build)|jsx|useeffect|usestate|async\/await)\b/i;
const codingStack = /\b(?:javascript|typescript|react(?:js)?|node\.?js|python|golang|rust|css|html|java|vue|c\+\+|c#|go)(?!\w)/i;
const codingTask = /\b(?:configur\w*|install\w*|setup|set up|implement\w*|compil\w*|build|fix|code|coding|syntax|debug\w*|errors?|tests?|functions?|components?|hooks?|arrays?|promises?|interfaces?|types?|generics?|modules?|closures?|dependencies|packages?|exceptions?|methods?|variables?|classes?|loops?|imports?|async|render\w*|tutorial|programming)\b/i;

export function inScope(message: string, context: boolean, discovery: boolean) {
  if (unsafeTopic(message)) return false;
  if (discovery || domain.test(message)) return true;
  if (tools.test(message) || (codingStack.test(message) && codingTask.test(message))) return true;
  if (/\b(?:build|compile|lint|debug|run|install|test|fix)\b.{0,45}\b(?:project|library|package|tests?|code|error|bug|locally)\b/i.test(message)) return true;
  if (/^(?:hi|hey|hello|help|what can you do|how do i start|where do i start)[!.? ]*$/i.test(message)) return true;
  return context && (continuation.test(message) || /\b(?:setup|set up|install|run|fix|patch|test|build|review|change|deploy|file|code|diff|error|stack|docs|traceback)\b/i.test(message));
}

// Immediately available even before the new public guides are indexed.
export function coachingNotes(message: string) {
  if (/\b(?:first|start|beginner|easy|pick|choose|claim|journey)\b/i.test(message)) {
    return "Help pick one small task. Read CONTRIBUTING, check assignment, linked PRs and recent comments, then confirm the intended result with the maintainer. Suggest reproducing the problem and running one relevant test before editing. For non-code work, verify one example or broken link. Never assume zero comments means available.";
  }
  if (/\b(?:review|pull request|pr|feedback|checks|ci)\b/i.test(message)) {
    return "Ask for the first failing check or reviewer comment with secrets removed. Compare the base branch, reproduce with the project's documented command, and explain the smallest change and test evidence. Keep work on the same PR branch.";
  }
  return "";
}
