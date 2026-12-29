import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { transform } from "esbuild";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient } from "@tanstack/react-query";
import { readHistory } from "../src/services/historyPages.js";
import { refreshContributions, syncKey, watchContributions, intervalMs } from "../src/services/contributionRefresh.js";
import { valley } from "../src/utils/valley.js";

test("paged history reads all rows, keeps tie order and never publishes partial results", async () => {
  const data = Array.from({length: 1251}, (_, id) => ({id}));
  const calls = [];
  const build = () => ({
    order(column, opts) {
      calls.push(column);
      assert.equal(opts.ascending, false);
      return this;
    },
    range(start, end) {
      calls.push([start,end]);
      return { data: data.slice(start,end+1) };
    },
  });
  assert.deepEqual(await readHistory(build), data);
  assert.deepEqual(calls, ["created_at","id",[0,499],"created_at","id",[500,999],"created_at","id",[1000,1499]]);
  await assert.rejects(readHistory(() => ({
    ...build(),
    range(start) { return start ? { error: Error("second page") } : {data:data.slice(0,500)}; },
  })),/second page/);
});

test("Profile and Status join an in-flight sync per owner, manual refresh and retry remain available", async () => {
  const client = new QueryClient();
  const counts = [], commits = [];
  const run = id => refreshContributions(client, id, async owner => {
    counts.push(owner);
    return { success: true };
  }, owner => commits.push(owner));
  await Promise.all([run("a"),run("a"),run("b")]);
  assert.deepEqual(counts,["a","b"]);
  assert.deepEqual(commits,["a","b"]);
  const previous = client.getQueryData(syncKey("a"));
  await assert.rejects(refreshContributions(client,"a", async () => ({success:false,error:"offline"}),assert.fail), /offline/);
  assert.equal(client.getQueryData(syncKey("a")),previous);
  await run("a");
  assert.deepEqual(commits,["a","b","a"]);
  client.clear();
});

function browserFixture(t) {
  const browser = new EventTarget(), doc = new EventTarget(), network = {onLine:true};
  for (const [name, value] of Object.entries({window:browser,document:doc,navigator:network})) {
    const descriptor = Object.getOwnPropertyDescriptor(globalThis,name);
    Object.defineProperty(globalThis,name,{value, configurable:true});
    t.after(() => {
      if (descriptor) Object.defineProperty(globalThis,name,descriptor);
      else delete globalThis[name];
    });
  }
  return { browser, doc, network };
}

test("automatic sync uses remaining freshness and pauses while offline, hidden or unmounted", async t => {
  const {browser,doc,network} = browserFixture(t);
  t.mock.timers.enable({apis:["Date","setTimeout"],now:1_800_000_000_000});
  const last = new Date(Date.now()-30_000).toISOString();
  const run = t.mock.fn(async () => { throw Error("offline"); });
  const stop = watchContributions(() => last,run);
  t.mock.timers.tick(89_999);
  assert.equal(run.mock.callCount(),0);
  doc.hidden = true;
  doc.dispatchEvent(new Event("visibilitychange"));
  t.mock.timers.tick(intervalMs);
  network.onLine = false;
  doc.hidden = false;
  doc.dispatchEvent(new Event("visibilitychange"));
  assert.equal(run.mock.callCount(),0);
  network.onLine = true;
  browser.dispatchEvent(new Event("online"));
  await Promise.resolve();
  await Promise.resolve();
  assert.equal(run.mock.callCount(),1);
  t.mock.timers.tick(intervalMs-1);
  assert.equal(run.mock.callCount(),1);
  t.mock.timers.tick(1);
  assert.equal(run.mock.callCount(),2);
  stop();
  await Promise.resolve();
  await Promise.resolve();
  t.mock.timers.tick(intervalMs*2);
  browser.dispatchEvent(new Event("online"));
  assert.equal(run.mock.callCount(),2);
});

test("valley shares static canvas layers, respects motion preferences and stops timers", t => {
  const {browser,doc} = browserFixture(t);
  let visible, layers = 0, frames = 0;
  const canvas = () => ({clientWidth:375,getContext:()=>({
    fillRect(){}, createLinearGradient(){return {addColorStop(){}};},
    createRadialGradient(){return {addColorStop(){}};}, save(){},restore(){},translate(){},
    drawImage(){frames++;},
  })});
  doc.createElement = () => { layers++; return canvas(); };
  browser.IntersectionObserver = class {
    constructor(fn) { visible = on => fn([{isIntersecting:on}]); }
    observe() {}
    disconnect() {}
  };
  globalThis.IntersectionObserver = browser.IntersectionObserver;
  t.after(() => { delete globalThis.IntersectionObserver; });
  t.mock.timers.enable({apis:["setInterval"]});
  const stop = valley(canvas(),false,false,"home");
  visible(true);
  t.mock.timers.tick(160);
  assert.equal(frames,2);
  doc.hidden = true;
  doc.dispatchEvent(new Event("visibilitychange"));
  t.mock.timers.tick(480);
  assert.equal(frames,2);
  doc.hidden = false;
  doc.dispatchEvent(new Event("visibilitychange"));
  t.mock.timers.tick(160);
  assert.equal(frames,3);
  visible(false);
  t.mock.timers.tick(320);
  assert.equal(frames,3);
  visible(true);
  stop();
  valley(canvas(),false,true,"home")();
  assert.equal(layers,1);
  valley(canvas(),true,true,"home")();
  valley(canvas(),false,true,"land")();
  assert.equal(layers,3);
  t.mock.timers.tick(640);
  assert.equal(frames,6);
});

test("compact SVG paths preserve every painted sprite pixel and its color", async () => {
  const source = await readFile("src/components/Valley.jsx","utf8");
  const {code} = await transform(source,{loader:"jsx",format:"cjs"});
  const {Pixel,pictures,palette} = new Function("module","require",code+"\nreturn {Pixel,pictures,palette};")(
    {exports:{}},()=>React);
  for (const [name, rows] of Object.entries(pictures)) {
    const svg = renderToStaticMarkup(React.createElement(Pixel,{name}));
    const pixels = rows.map(row=>Array(row.length).fill(null));
    for (const [,fill,path] of svg.matchAll(/<path fill="([^"]+)" d="([^"]+)"/g)) {
      for (const [,x,y,width] of path.matchAll(/M(\d+) (\d+)h(\d+)v1H\d+Z/g)) {
        pixels[y].fill(fill,Number(x),Number(x)+Number(width));
      }
    }
    assert.deepEqual(pixels, rows.map(row=>Array.from(row,c=>palette[c]||null)),name);
    assert.ok((svg.match(/<path /g)||[]).length <= Object.keys(palette).length);
  }
});
