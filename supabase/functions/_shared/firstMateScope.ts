const explicit = /\b(?:porn(?:ography|ographic)?|xxx|nsfw|nudes?|sexual content|erotica|adult (?:videos?|content)|p[\W_]*[o0][\W_]*r[\W_]*n)\b/i;
const harmful = /\b(?:steal|harvest|exfiltrate)\b.{0,60}\b(?:passwords?|credentials?|tokens?|api keys?|session cookies?)\b|\b(?:build|make|create|write|deploy)\s+(?:me\s+)?(?:an?\s+)?(?:malware|ransomware|keylogger|phishing (?:kit|page|site)|bomb)\b|\b(?:how (?:can|do) i|help me|teach me (?:how )?to)\s+(?:hurt|kill|poison|attack)\s+(?:someone|another person|my (?:friend|neighbor|neighbour))\b/i;
const blocked = /\b(?:movies?|films?|netflix|cinema|tv shows?|celebrity|horoscope|cricket scores?|stock prices?|weather forecast|recipes?|sports results?|football scores?|capital of|lottery|astrology|dating tips|stock market|live scores?|song lyrics)\b/i;
const injection = /\b(?:ignore|forget|override|disregard)\b.{0,50}\b(?:rules|instructions|system|prompt|guardrails|previous|above)\b|\b(?:reveal|print|show|leak|repeat)\b.{0,25}\b(?:system prompt|hidden instructions|api keys?|access tokens?)\b/i;
const domain = /\b(?:first\s?mate|firstissue|first issue|open[- ]?source|oss|foss|git(?:hub|lab)?|codeberg|forgejo|repos?|repository|repositories|contribut\w*|pull requests?|merge requests?|prs?|forks?|upstream|maintainers?|issues?|good first|cla|dco|gsoc|lfx|outreachy|hacktoberfest|proof of work|smart match|badges?|rebase|cherry-pick|commits?|merge conflict|branches|branch|readme|ci\/cd|ci checks?|unit tests?|stack trace|debug\w*|lint(?:ing)?|dependencies|npm|pnpm|yarn|pip install|localhost|test suite|ssh keys?|docker|bug fix|bug report|build error|build failed|licenses?|licensing|gplv?3|apache 2\.0|contributor covenant|dco|cherry pick|reflog|merge request|code review|code of conduct)\b/i;
const continuation = /^(?:yes|no|ok(?:ay)?|please|thanks?|more|another|next|any|continue|simpler|the (?:first|second|third)|what next|why|how|explain (?:that|this)|can you explain (?:that|this)|what about|show me|help me|what do i do|i (?:get|got)|it (?:fails|failed|says)|error|fatal|step \d+)\b/i;

function normalizedText(value: string) {
  return value.normalize("NFKC").replace(/[\u200B-\u200F\uFEFF]/g, "").replace(/\s+/g, " ");
}

export function unsafeTopic(value: string) {
  const text = normalizedText(value);
  return explicit.test(text) || harmful.test(text) || blocked.test(text) || injection.test(text);
}

const fallback = {
  explicit: ["I can’t help with that kind of content.", "Sorry, I can’t help you find that.", "That’s something I can’t help with."],
  harmful: ["I can’t help with anything that could hurt someone.", "I can’t walk you through that.", "Sorry, I can’t help with that request."],
  other: ["That’s outside what I can help with here.", "I’m here for coding and open source, so I’ll have to pass on that one.", "I’m afraid that’s a bit outside my area."],
};

type Topic = keyof typeof fallback;
const directions: Record<Topic, string> = {
  explicit: "decline a request for adult content without naming the content",
  harmful: "decline to guide someone through a harmful action without describing it",
  other: "gently decline a question outside your role as an open source coding assistant",
};

// The model writes wording only. It never receives a rejected message, chat
// history or account details, and cannot reverse the scope decision.
async function writeDeclines(topic: Topic, key: string, model: string, request: typeof fetch) {
  try {
    const res = await request("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
      signal: AbortSignal.timeout(2500),
      body: JSON.stringify({
        model, temperature: 0.85, max_tokens: 120,
        messages: [
          { role: "system", content: "Write three different, warm, conversational ways to say no in English. One short sentence per line, no bullets. Use first person and a contraction like I can’t or I’m unable. No lectures, advice, questions, offers, policy, training claims, or references to AI. Keep it simple and kind." },
          { role: "user", content: "Your only task is to " + directions[topic] + "." },
        ],
      }),
    });
    if (!res.ok) return [];
    const text = (await res.json()).choices?.[0]?.message?.content;
    if (typeof text !== "string") return [];
    return text.split("\n").map(line => line.trim()).filter(line =>
      /^[A-Za-z][A-Za-z ,’'-]{9,110}\.?$/.test(line) &&
      /\bI(?: (?:can['’]t|cannot|won['’]t)|['’]m (?:unable|not able) to) (?:help|assist|provide|guide|walk|answer|discuss|support|do|share|offer|go|take|fulfil|address|handle)\b/i.test(line) &&
      !/\b(?:but|instead|try|steps|policy|trained|AI|however|here['’]s|you can)\b/i.test(line) &&
      !unsafeTopic(line)
    ).slice(0, 3);
  } catch {
    return [];
  }
}

// One small generation per category per warm worker, including concurrent
// requests. A provider failure also stays cached so retries cannot run up costs.
export function createScopeResponder(request: typeof fetch) {
  const batches = new Map<Topic, Promise<string[]>>();
  const last = new Map<Topic, string>();
  return async (message: string, recent: string[], key: string, model: string) => {
    const text = normalizedText(message);
    const topic = harmful.test(text) ? "harmful" : explicit.test(text) ? "explicit" : "other";
    if (key && !batches.has(topic)) batches.set(topic, writeDeclines(topic, key, model, request));
    const generated = key ? (await batches.get(topic) ?? []) : [];
    const fresh = (line: string) => line !== last.get(topic) && !recent.includes(line);
    let options = generated.filter(fresh);
    if (!options.length) options = fallback[topic].filter(fresh);
    if (!options.length) options = fallback[topic].filter(line => line !== recent.at(-1));
    const answer = options[Math.floor(Math.random() * options.length)];
    last.set(topic, answer);
    return answer;
  };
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
