// Only exact, public examples are eligible. No arbitrary prompts, answers,
// profile data or conversation history ever enter this cache.
const examples = [
  "How do I prepare a proposal for Google Summer of Code (GSoC)?",
  "How do I fix a merge conflict using git rebase upstream/main?",
  "What is the difference between MIT, Apache 2.0, and GPLv3 licenses?",
  "How do I debug failed GitHub Actions CI checks on my PR?",
  "How do I make my first open source contribution?",
  "How do I create a pull request?",
  "How do I resolve a merge conflict?",
  "What is a pull request?",
  "How do I fork a repository?",
  "What is Git?",
  "What is GitHub?",
];

type Cache = {
  read(keys: string[]): Promise<unknown[]>;
  write(entries: [string, unknown, number][]): void;
};
const valid = (v: unknown): v is number[] =>
  Array.isArray(v) && v.length === 1536 && v.every(Number.isFinite);

export function publicEmbeddings(cache: Cache) {
  const local = new Map<string, { expires: number; vector: number[] }>();
  const pending = new Map<string, Promise<number[]>>();
  return async (question: string, load: () => Promise<number[]>) => {
    if (!examples.includes(question)) return load();
    const key = "firstmate:embedding:3-small:v1:" + encodeURIComponent(question);
    const hit = local.get(key);
    if (hit && hit.expires > Date.now()) return hit.vector;
    const inFlight = pending.get(key);
    if (inFlight) return inFlight;
    const job = (async () => {
      // Keep slow Redis requests off the critical path.
      let timer: ReturnType<typeof setTimeout> | undefined;
      const [cached] = await Promise.race([
        cache.read([key]).catch(() => []),
        new Promise<unknown[]>(resolve => { timer = setTimeout(() => resolve([]), 100); }),
      ]).finally(() => clearTimeout(timer));
      const vector = valid(cached) ? cached : await load();
      if (valid(vector)) {
        local.set(key, { vector, expires: Date.now() + 3600_000 });
        if (!valid(cached)) cache.write([[key, vector, 86400]]);
      }
      return vector;
    })();
    pending.set(key, job);
    try { return await job; } finally { pending.delete(key); }
  };
}

// A streaming request transfers ownership of the existing quota reservation
// to this pump. Only a complete, validated answer can commit it.
export function streamAnswer(upstream: ReadableStream<Uint8Array>, headers: HeadersInit, hooks: {
  requestStart: number;
  blocked: (answer: string) => boolean;
  finalize: (answer: string) => Promise<Response>;
  release: () => Promise<void>;
  report: (outcome: string, firstText?: number) => void;
}) {
  const reader = upstream.pipeThrough(new TextDecoderStream()).getReader();
  const encoder = new TextEncoder();
  let cancelled = false;
  let firstText: number | undefined;
  let cleanup: Promise<void> | undefined;
  const release = () => cleanup ??= hooks.release();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const emit = (event: unknown) => {
        if (!cancelled) controller.enqueue(encoder.encode(JSON.stringify(event) + "\n"));
      };
      let buffer = "", answer = "", sent = 0;
      let outcome = "interrupted";
      try {
        // OpenRouter sends one JSON data event per line, interspersed with
        // comment heartbeats. Neither UTF-8 nor event boundaries match reads.
        events: while (!cancelled) {
          const { value, done } = await reader.read();
          if (cancelled) return;
          if (done) throw new Error("Missing completion marker");
          buffer += value;
          let end;
          while ((end = buffer.indexOf("\n")) !== -1) {
            const line = buffer.slice(0, end).trim();
            buffer = buffer.slice(end + 1);
            if (!line.startsWith("data:")) continue;
            const data = line.slice(5).trim();
            if (data === "[DONE]") break events;
            const event = JSON.parse(data);
            const choice = event.choices?.[0];
            if (event.error || choice?.error || ["error", "content_filter", "length"].includes(choice?.finish_reason)) {
              throw new Error("Generation interrupted");
            }
            const delta = choice?.delta?.content;
            if (typeof delta !== "string" || !delta) continue;
            answer += delta;
            if (answer.length > 100000) throw new Error("Oversized completion");
            // Check the accumulated text, including phrases split across tokens.
            // Only preview completed sentences/lines. Never render partial HTML.
            const tail = answer.slice(sent);
            if (!/[.!?]\s|\n/.test(tail)) continue;
            if (hooks.blocked(answer)) break events;
            const through = Math.max(tail.lastIndexOf("\n"), tail.search(/[.!?]\s/)) + 1;
            firstText ??= Math.round(performance.now() - hooks.requestStart);
            emit({ delta: tail.slice(0, through) });
            sent += through;
          }
        }
        if (cancelled) return;
        if (!answer.trim()) throw new Error("Empty completion");
        const result = await hooks.finalize(answer);
        const payload = await result.json();
        outcome = payload.out_of_scope ? "redirect" : "complete";
        emit({ result: payload });
      } catch {
        emit({ error: "FirstMate’s response was interrupted. Please try again." });
      } finally {
        void reader.cancel().catch(() => {});
        await release();
        hooks.report(cancelled ? "cancelled" : outcome, firstText);
        if (!cancelled) controller.close();
      }
    },
    async cancel() {
      cancelled = true;
      await Promise.all([release(), reader.cancel().catch(() => {})]);
    },
  });
  const responseHeaders = new Headers(headers);
  responseHeaders.set("Content-Type", "application/x-ndjson; charset=utf-8");
  responseHeaders.set("Cache-Control", "no-store, no-transform");
  return new Response(stream, { headers: responseHeaders });
}
