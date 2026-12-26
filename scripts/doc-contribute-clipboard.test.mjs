import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const src = readFileSync("src/components/DocContributeModal.jsx", "utf8");
const body = (src.match(/const copyText = async \(text, key\) => \{([\s\S]*?)\n  \};/) || [])[1];

// Runs the component's own handler with a mocked clipboard, state setter and timers.
const setup = (clipboard) => {
  assert.ok(body, "async copyText handler not found");
  const view = { status: null, timers: new Map() };
  let id = 0;
  const copy = new Function(
    "navigator", "attemptRef", "timerRef", "setCopyStatus", "setTimeout", "clearTimeout",
    `return async (text, key) => {${body}\n};`
  )(
    { clipboard },
    { current: 0 },
    { current: null },
    (value) => (view.status = value),
    (fn) => (view.timers.set(++id, fn), id),
    (timer) => view.timers.delete(timer)
  );
  return { view, copy };
};

for (const key of ["pr-cmds", "template"]) {
  test(`${key}: success shows only once the copy completes, then clears`, async () => {
    let finish;
    const { view, copy } = setup({ writeText: () => new Promise((resolve) => (finish = resolve)) });
    const pending = copy("text", key);
    assert.equal(view.status, null);
    finish();
    await pending;
    assert.deepEqual(view.status, { key, ok: true });
    [...view.timers.values()].forEach((fn) => fn());
    assert.equal(view.status, null);
  });

  test(`${key}: a rejected copy reports failure and a retry can succeed`, async () => {
    let blocked = true;
    const { view, copy } = setup({
      writeText: async () => {
        if (blocked) throw new Error("NotAllowedError");
      },
    });
    await copy("text", key);
    assert.deepEqual(view.status, { key, ok: false });
    assert.equal(view.timers.size, 0, "the failure message must not time out");
    blocked = false;
    await copy("text", key);
    assert.deepEqual(view.status, { key, ok: true });
  });
}

test("a missing clipboard API reports failure", async () => {
  const { view, copy } = setup(undefined);
  await copy("text", "template");
  assert.deepEqual(view.status, { key: "template", ok: false });
});

test("an older timer or slower copy never replaces a newer result", async () => {
  const finish = [];
  const { view, copy } = setup({ writeText: () => new Promise((resolve) => finish.push(resolve)) });
  const slow = copy("text", "pr-cmds");
  const latest = copy("text", "template");
  finish[1]();
  await latest;
  finish[0]();
  await slow;
  assert.deepEqual(view.status, { key: "template", ok: true });

  const next = copy("text", "pr-cmds");
  assert.equal(view.timers.size, 0, "the previous timer must be cancelled");
  finish[2]();
  await next;
  assert.deepEqual(view.status, { key: "pr-cmds", ok: true });
});

test("each button shows its own status and failure message", () => {
  for (const key of ["pr-cmds", "template"]) {
    assert.ok(src.includes(`isCopied("${key}") ?`));
    assert.ok(src.includes(`{renderCopyError("${key}")}`));
  }
  assert.match(src, /role="alert"/);
});
