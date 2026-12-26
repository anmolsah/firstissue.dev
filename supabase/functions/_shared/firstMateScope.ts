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

// Only handle complete conversational turns here. A greeting followed by a
// coding question or an issue search must still reach the normal pipeline.
const identity = /^(?:who (?:are you|(?:built|created|made) you|is first ?mate|am i (?:talking|speaking|chatting) (?:to|with))|what (?:are you|is first ?mate|is your (?:name|role|purpose))|(?:(?:can|could) you )?(?:introduce yourself|tell me (?:a little )?about yourself)|are you (?:an? )?(?:ai|bot|chatbot|human|real person))$/;
const capabilities = /^(?:what (?:can (?:you|first ?mate) (?:do|help (?:me )?with)|do you do|are your (?:capabilities|features|skills|limits|limitations))|how (?:can|do) (?:you|first ?mate) help(?: me)?|(?:can|could) you help(?: me)?|how (?:do|can) i use (?:you|first ?mate)|help)(?: for me| here)?$/;

export function conversationReply(message: string, hasIssue = false) {
  if (unsafeTopic(message)) return;
  const text = normalizedText(message).toLowerCase()
    .replace(/’/g, "'").replace(/\bwhat's\b/g, "what is").replace(/\bwho's\b/g, "who is")
    .replace(/\bwho (?:r|are) (?:u|you)\b/g, "who are you")
    .replace(/[!.,?]+/g, " ").replace(/\s+/g, " ").trim();
  const question = text.replace(/^(?:hello|hey|hi|good (?:morning|afternoon|evening))\b(?: (?:there|first ?mate))?\s*/, "")
    .replace(/^please /, "").replace(/ please$/, "");
  if (!question && text) return "Hi! I’m FirstMate. What are you working on, or would you like help finding your first issue?";
  if (/^(?:how (?:do|can) i get started|where (?:do|can) i begin|(?:can you )?(?:help me )?(?:find|choose|pick|suggest|recommend) (?:me )?an? (?:beginner[- ]friendly |beginner )?project)$/.test(question)) {
    return "Let’s start with a small change you can test. What language or framework do you like using? If you’d rather work on documentation, that’s a good starting point too.";
  }
  if (/^(?:thanks|thank you|thanks a lot|thank you so much|thanks for (?:that|your help|the help))(?: first ?mate)?$/.test(question)) {
    return "You’re welcome! Good luck with your contribution.";
  }
  if (/^how (?:are you|are you doing|is it going)$/.test(question)) {
    return "I’m ready to help. What are you working on today?";
  }
  // Handle both “Who are you?” and combined introductions like
  // “Who are you and what can you do?” without matching a partial request.
  const parts = question.split(/ (?:and )?(?=what (?:can|do|are)|how (?:can|do)|who are)/);
  if (!parts.every(part => identity.test(part) || capabilities.test(part))) return;

  const intro = "I’m FirstMate, the AI assistant on FirstIssue.dev.";
  if (/\b(?:created|built|made) you\b/.test(question)) {
    return intro + " I’m part of the open-source FirstIssue.dev project. You can see who’s contributed in the [project repository](https://github.com/anmolsah/firstissue.dev/graphs/contributors).";
  }
  if (/\b(?:limits|limitations)\b/.test(question)) {
    return intro + " I can explain code and suggest changes, but I can’t edit your repository, submit a pull request for you or guarantee that an issue is still available.";
  }
  if (!hasIssue && capabilities.test(question)) {
    return intro + " I can find issues that match your skills, help debug code and review a pull request. I can also build a learning roadmap, suggest hackathons, help you approach a mentor or look for funding for an open-source project. What would you like to work on?";
  }
  if (hasIssue) return intro + " I can help you understand the issue you have open, figure out how to reproduce it and plan a test. Which part are you stuck on?";
  return intro + " I can help you find a beginner-friendly issue, set up the project, debug a failing test or get your first pull request ready for review.\n\nWhat language would you like to use for your first issue?";
}

// Allow practical questions about the tools covered by the public manuals.
// Ambiguous terms like “go” and “rust” need an additional programming signal.
const webStack = /\b(?:sql|postgres(?:ql)?|mysql|sqlite|supabase|databases?|graphql|apis?|webhooks?|http status|cors|regex|typescript|javascript|golang|python|html|css|div|flexbox|tailwind(?:css)?|vite|webpack|next\.?js|node\.?js)\b/i;
const environment = /\b(?:kubernetes|linux|powershell|bash|wsl2?|vscode|vs code|virtual environments?|environment variables?|cloud computing|vercel|netlify|localhost|deployment pipeline)\b/i;
const tools = /\b(?:gitignore|gitattributes|gitconfig|gitmodules|githooks|codeowners|gh (?:auth|pr|issue|repo|run|workflow)|eslint|tsconfig|package(?:-lock)?\.json|npmrc|semver|pre-commit|changelog|venv|pytest|unittest|doctest|cargo (?:build|test|check|run|workspace)|go (?:mod|test|build)|jsx|useeffect|usestate|async\/await)\b/i;
const codingStack = /\b(?:react(?:js)?|rust|java|vue|c\+\+|c#|go|ruby|swift|kotlin|php)(?!\w)/i;
const codingTask = /\b(?:configur\w*|install\w*|setup|set up|implement\w*|compil\w*|build|fix|code|coding|syntax|learn|examples?|beginners?|project|framework|pointers?|compiler|debug\w*|errors?|tests?|functions?|components?|hooks?|arrays?|promises?|interfaces?|types?|generics?|modules?|closures?|dependencies|packages?|exceptions?|methods?|variables?|classes?|loops?|imports?|async|render\w*|tutorial|programming)\b/i;

const development = /\b(?:data structures?|algorithms?|binary search|time complexity|linked lists?|recursion|tuples?|object[- ]oriented|unit testing|programming|coding|source code|code snippets?|codebase|frontend|backend|full[- ]stack|web development|developer portfolio|tech stack|dev environment|syntaxerror|typeerror|referenceerror|modulenotfounderror|traceback|stack overflow|segmentation fault)\b/i;
const followUp = /^(?:(?:can you |could you |please )?(?:give|show) me (?:an? |another )?example|(?:can you |could you |please )?(?:explain|simplify|repeat|summarize) (?:it|that|this)(?: again| more simply| in simple (?:terms|words|english))?|(?:i['’]?m |i am )?(?:stuck|confused|lost)|i (?:don['’]?t|do not) understand|(?:that|it) didn['’]?t work|in (?:simple|plain) english|step by step|then what|what else|which one|more details)[.!? ]*$/i;

const guidance = {
  roadmap: {
    match: /\b(?:road ?maps?|(?:learning|study|preparation|practice|contribution)[ -](?:plans?|paths?|schedules?|timelines?)|(?:weekly|daily|step[ -]by[ -]step|\d+[- ](?:day|week|month)s?) (?:plan|schedule)|guide me (?:for|over|through) (?:the )?(?:next )?(?:\d+|a|one|two|three|four|six|twelve) (?:days?|weeks?|months?)|(?:make|build|create|design|give me) (?:me )?a (?:personalized )?plan|plan (?:for |to )?(?:my |me )?(?:learning|study|learn|studies)|(?:personalized|custom) curriculum|what (?:should|can) i learn (?:first|next))\b/i,
    advice: "For a learning roadmap, use the learner’s goal, current skills, deadline and available hours. Give achievable milestones, a practice task and a way to check progress for each phase. Start with one task today. For a first contribution see https://firstissue.dev/docs/getting-started/first-steps.",
  },
  hackathon: {
    match: /\b(?:hack[ -]?athons?|hackfests?|(?:coding|programming|developer|software|code) (?:competitions?|contests?|challenges?)|competitive programming|devpost|mlh|codeathons?)\b/i,
    advice: "For hackathons and coding competitions, match experience, location, eligibility, online or in-person preference, dates and team size. For discovery point to https://devpost.com/hackathons or https://mlh.io/events. For preparation scope a small demo, split responsibilities and check submission rules.",
  },
  mentor: {
    match: /\b(?:mentors?|mentoring|mentorships?|mentees?|co-mentor(?:ing)?|find (?:a |an )?(?:coding |programming )?coach)\b/i,
    advice: "For mentorship, distinguish finding a mentor from volunteering as one. Suggest relevant public project channels, contribution guides and https://mentorship.linuxfoundation.org/. Help write a short introduction with one specific question and evidence of work. Never infer a person's availability or invent contact details.",
  },
  funding: {
    match: /\b(?:funding|fundraising|grants?(?! (?:access|permissions?|privileges?|select|usage|admin|read|write))|micro[ -]?grants?|sponsors?|sponsoring|sponsorships?|crowdfunding|open ?collective|cloud credits?|fund (?:my|our|a|an) (?:open[- ]source )?project|financial support for my project)\b/i,
    advice: "For open-source funding, distinguish grants, recurring sponsorships and service credits. Consider project license, community impact, geography and actual costs. Help draft a transparent request using only supplied facts. Useful starting points include https://github.com/sponsors, https://opensource.guide/getting-paid/ and https://fossunited.org/grants for relevant projects in India. Never promise acceptance or request secrets.",
  },
};

type GuidanceTopic = keyof typeof guidance;
const topics = Object.keys(guidance) as GuidanceTopic[];
const planningDetail = /\b(?:\d+\s*(?:hours?|hrs?|days?|weeks?|months?)|per week|weekends?|beginner|intermediate|advanced|online|remote|in[- ]person|solo|team of|budget|eligibility|eligible|deadline|application|proposal|apply|outreach|draft|shortlist|write (?:a |the )?(?:message|email)|cold email|contact them|hours? (?:a|per) (?:day|week))\b|^(?:any in|only in|based in|i live in|i['’]?m in|for students|how much|which ones?|more|another)\b|[$₹€£]\s*\d/i;
const unrelatedGoal = /\b(?:visa sponsorship|sponsor (?:my|a) visa|tuition|student loans?|mortgage|wedding|weight loss|bodybuilding|sports team|real estate|personal loans?|visa sponsors?|(?:sponsor|fund) my education)\b/i;

function isPlanningReply(message: string) {
  if (/\b(?:startups?|issues?|repositories|repos?|errors?|debug|fix|install|configure|explain|what is)\b/i.test(message)) return false;
  return planningDetail.test(message) || followUp.test(message) ||
    (message.length <= 80 && !message.includes("?") && (webStack.test(message) || codingStack.test(message)));
}

export function guidanceTopics(message: string, history: Array<{role: string; content: string}> = []): GuidanceTopic[] {
  if (unsafeTopic(message) || unrelatedGoal.test(message)) return [];
  const direct = topics.filter(topic => guidance[topic].match.test(message));
  if (direct.length) return direct;
  // Carry a short answer to a planning question across turns. A new subject
  // ends the thread, even when older messages mention funding or mentors.
  if (!isPlanningReply(message)) return [];
  for (const turn of history.slice(-6).reverse()) {
    if (turn.role !== "user") continue;
    if (unsafeTopic(turn.content) || unrelatedGoal.test(turn.content)) break;
    const previous = topics.filter(topic => guidance[topic].match.test(turn.content));
    if (previous.length) return previous;
    if (!isPlanningReply(turn.content)) break;
  }
  return [];
}

// “Find a mentor for this issue” requests advice. “Find issues with
// mentors” requests cards. Keep the ordinary discovery rules for other messages.
export function requestsGuidance(message: string, selected: GuidanceTopic[]) {
  if (!selected.length) return false;
  const target = /\b(?:issues?|tickets?|tasks?|repos? to contribute)\b/i.exec(message);
  if (!target) return true;
  const prefix = message.slice(0, target.index);
  const subject = prefix.split(/\b(?:find|show|suggest|recommend|search|list|get|give)\b/i).at(-1) ?? "";
  return selected.some(topic => guidance[topic].match.test(subject));
}

export function inScope(message: string, context: boolean, discovery: boolean, selected = guidanceTopics(message)) {
  if (unsafeTopic(message)) return false;
  if (selected.length || discovery || domain.test(message) || development.test(message)) return true;
  if (conversationReply(message) || (context && followUp.test(message))) return true;
  if (tools.test(message) || webStack.test(message) || environment.test(message)) return true;
  if (codingStack.test(message) && codingTask.test(message)) return true;
  if (/\b(?:build|compile|lint|debug|run|install|test|fix)\b.{0,45}\b(?:project|library|package|tests?|code|error|bug|locally)\b/i.test(message)) return true;
  if (/^(?:what (?:is|are)|explain|help me (?:learn|understand)) (?:react(?:js)?|rust|java|vue|c\+\+|c#|golang|php|kotlin|ruby|swift)[!.? ]*$/i.test(message)) return true;
  if (/^(?:how do i start|where do i start)[!.? ]*$/i.test(message)) return true;
  return context && (continuation.test(message) || /\b(?:setup|set up|install|run|fix|patch|test|build|review|change|deploy|file|code|diff|error|stack|docs|traceback)\b/i.test(message));
}

// Immediately available even before the new public guides are indexed.
export function coachingNotes(message: string, selected = guidanceTopics(message)) {
  if (selected.length) {
    return [
      ...selected.map(topic => guidance[topic].advice),
      "Keep guidance focused on software development and open source. Ask a short clarifying question when a key constraint is missing. Use prior answers. The directories are starting points, not live search results. Do not claim current openings, amounts, deadlines, eligibility or availability without evidence. Link to the relevant official source for verification. Never claim to have contacted someone or submitted an application.",
    ].join("\n");
  }
  if (/\b(?:first|start|beginner|easy|pick|choose|claim|journey)\b/i.test(message)) {
    return "Help pick one small task. Read CONTRIBUTING, check assignment, linked PRs and recent comments, then confirm the intended result with the maintainer. Suggest reproducing the problem and running one relevant test before editing. For non-code work, verify one example or broken link. Never assume zero comments means available.";
  }
  if (/\b(?:review|pull request|pr|feedback|checks|ci)\b/i.test(message)) {
    return "Ask for the first failing check or reviewer comment with secrets removed. Compare the base branch, reproduce with the project's documented command, and explain the smallest change and test evidence. Keep work on the same PR branch.";
  }
  return "";
}
