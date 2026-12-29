// Draft text is transient. Only the final frame contains the validated
// answer, citations, issue cards and the settled quota for chat history.
export async function readFirstMateResponse(response, preview) {
  if (!response.headers.get("content-type")?.includes("application/x-ndjson")) {
    return response.json();
  }
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let pending = "";
  let draft = "";
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) throw new Error("The response ended early. Please retry.");
      pending += value;
      let end;
      while ((end = pending.indexOf("\n")) !== -1) {
        const line = pending.slice(0, end).trim();
        pending = pending.slice(end + 1);
        if (!line) continue;
        const frame = JSON.parse(line);
        if (frame.error) throw new Error(frame.error);
        if (frame.result) return frame.result;
        if (typeof frame.delta === "string") {
          draft += frame.delta;
          preview(draft);
        }
      }
    }
  } finally {
    void reader.cancel().catch(() => {});
  }
}
