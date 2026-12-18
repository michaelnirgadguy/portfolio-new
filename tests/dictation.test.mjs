import test from "node:test";
import assert from "node:assert/strict";
import { POST } from "../app/api/transcribe/route.ts";

function request(type = "audio/mp4", origin = "https://www.mng-vid.com", size = 10) {
  return new Request("https://www.mng-vid.com/api/transcribe", {
    method: "POST", body: new Uint8Array(10),
    headers: { origin, "content-length": String(size), "content-type": type, "x-mimsy-voice": "1" },
  });
}

test("reject cross-site, unsupported and oversized requests before billing", async t => {
  const api = t.mock.method(globalThis, "fetch", async () => { throw Error("unexpected upload"); });
  assert.equal((await POST(request("audio/mp4", "https://other.example"))).status, 403);
  assert.equal((await POST(request("text/html"))).status, 415);
  assert.equal((await POST(request("audio/webm", undefined, 1600000))).status, 413);
  assert.equal(api.mock.callCount(), 0);
});

test("transcribe Safari and Android containers and limit repeated uploads", async t => {
  const api = t.mock.method(globalThis, "fetch", async (url, opts) => {
    assert.equal(url, "https://api.openai.com/v1/audio/transcriptions");
    assert.equal(opts.body.get("model"), "gpt-transcribe");
    assert.equal(opts.body.get("file").size, 10);
    return Response.json({ text: "  Show me a video  " });
  });
  for (const type of ["audio/mp4", "audio/webm;codecs=opus", "audio/ogg"]) {
    const res = await POST(request(type));
    assert.deepEqual(await res.json(), { text: "Show me a video" });
    assert.equal(res.headers.get("cache-control"), "no-store");
  }
  for (let i = 0; i < 5; i++) await POST(request());
  assert.equal((await POST(request())).status, 429);
  assert.equal(api.mock.callCount(), 8);
});
