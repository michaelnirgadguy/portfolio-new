// Run with Node 22.18+ or 24: node --test tests/mimsy-turn.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { sendTurn } from "../lib/llm/sendTurn.ts";
import { parseReply } from "../lib/llm/assistantSchema.ts";
import { compactLog } from "../lib/llm/compactLog.ts";

const ids = ["bus", "quantum"];
const reply = { action: "show_videos", videoIds: ["bus"], text: "Hop on!", chips: ["a","b","c"] };
const parse = (changes, textOnly = false) =>
  parseReply(JSON.stringify({ ...reply, ...changes }), ids, textOnly);

test("reject missing selections, discard unknown IDs and suppress commentary actions", () => {
  assert.throws(() => parse({ videoIds: ["missing"] }));
  assert.throws(() => parse({ chips: [] }));
  assert.deepEqual(parse({ videoIds: ["bus", "missing", "bus", "quantum"] }).videoIds, ids);
  assert.equal(parse({}, true).action, "none");
  assert.deepEqual(parse({ action: "show_contact_card" }).videoIds, []);
});

test("one request per action, keeping choices but dropping temporary instructions", async t => {
  let log = [];
  let result;
  const request = t.mock.method(globalThis, "fetch", async () => Response.json(result));
  for (const [action, field, expected] of [
    ["show_videos", "pendingVideoQueues", [["bus"]]],
    ["show_all_videos", "showAllVideos", true],
    ["show_contact_card", "showContactCard", true],
    ["dark_mode", "darkModeEnabled", true],
    ["light_mode", "darkModeEnabled", false],
    ["none", "pendingVideoQueues", []],
  ]) {
    result = { ...parse({ action }), status: "completed" };
    const syntheticAfterUser = action === "none" ? "comment only" : undefined;
    const turn = await sendTurn({ log, userText: "next", syntheticAfterUser, seenVideoIds: ["bus"] });
    const body = JSON.parse(request.mock.calls.at(-1).arguments[1].body);
    assert.deepEqual(body.seenVideoIds, ["bus"]);
    assert.equal(body.textOnly, !!syntheticAfterUser);
    assert.deepEqual(turn[field], expected);
    assert.equal(turn.nextLog.length, log.length + 2);
    assert.deepEqual(JSON.parse(turn.nextLog.at(-1).content).videoIds, result.videoIds);
    log = compactLog(turn.nextLog, 10);
  }
  assert.equal(request.mock.callCount(), 6);
  assert.equal(log.length, 10);
  assert.ok(!JSON.stringify(log).includes("comment only"));
});

import { readVideoSelection } from "../lib/llm/assistantSchema.ts";

test("only launch a complete single catalog selection", () => {
  for (const videoIds of [[], ["bus","quantum"], ["unknown"], ["bus"]]) {
    const json = JSON.stringify({ ...reply, videoIds });
    const end = json.indexOf("]");
    assert.equal(readVideoSelection(json.slice(0, end), ids), undefined);
    assert.equal(readVideoSelection(json.slice(0, end + 1), ids), videoIds.join() === "bus" ? "bus" : undefined);
  }
  assert.equal(readVideoSelection(JSON.stringify({ ...reply, action: "none" }), ids), undefined);
});

test("play before completion, reconstruct split unicode and persist one turn", async t => {
  let stream;
  const body = new ReadableStream({ start(c) { stream = c; } });
  t.mock.method(globalThis, "fetch", async () => new Response(body, {
    headers: { "content-type": "application/x-ndjson" },
  }));
  const seen = [];
  const pending = sendTurn({ log: [], userText: "bus", onVideo: id => seen.push(id) });
  const send = obj => {
    for (const byte of new TextEncoder().encode(JSON.stringify(obj) + "\n")) stream.enqueue(Uint8Array.of(byte));
  };
  send({ video: "bus" });
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(seen, ["bus"]);
  send({ ...reply, text: "Bus 🚌", status: "completed" });
  stream.close();
  const turn = await pending;
  assert.equal(turn.text, "Bus 🚌");
  assert.equal(turn.nextLog.length, 2);
  assert.deepEqual(seen, ["bus"]);
});

test("reject a stream that ends before confirmation", async t => {
  t.mock.method(globalThis, "fetch", async () => new Response('{"video":"bus"}\n', {
    headers: { "content-type": "application/x-ndjson" },
  }));
  await assert.rejects(sendTurn({ log: [], userText: "test", onVideo() {} }), /Incomplete/);
});
