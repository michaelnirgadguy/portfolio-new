export const runtime = "nodejs";

const extensions = new Map([
  ["audio/webm", "webm"], ["audio/mp4", "mp4"], ["audio/ogg", "ogg"],
]);
const maxBytes = 1_500_000;
// Small, per-instance burst guard. Do not retain audio or transcripts.
const bursts = new Map<string, { expires: number; count: number }>();

export async function POST(req: Request) {
  const origin = req.headers.get("origin");
  if (!origin || (origin !== "https://" + req.headers.get("host") && new URL(req.url).origin !== origin) || req.headers.get("x-mimsy-voice") !== "1") {
    return new Response(null, { status: 403 });
  }
  const type = req.headers.get("content-type")?.split(";")[0].trim() || "";
  const ext = extensions.get(type);
  if (!ext) return new Response(null, { status: 415 });
  const length = Number(req.headers.get("content-length"));
  if (!Number.isSafeInteger(length) || length < 1 || length > maxBytes) {
    return new Response(null, { status: 413 });
  }

  const now = Date.now();
  bursts.forEach((value, key) => { if (value.expires <= now) bursts.delete(key); });
  const key = req.headers.get("x-vercel-forwarded-for") || req.headers.get("x-real-ip") || "local";
  const burst = bursts.get(key) ?? { expires: now + 60000, count: 0 };
  bursts.set(key, burst);
  if (++burst.count > 8) return new Response(null, { status: 429 });

  try {
    const audio = await req.blob();
    if (!audio.size || audio.size > maxBytes) return new Response(null, { status: 413 });
    const form = new FormData();
    form.append("file", audio, "speech." + ext);
    form.append("model", "gpt-transcribe");
    const res = await fetch("https://api.openai.com/v1/audio/transcriptions", {
      method: "POST", body: form,
      headers: { Authorization: "Bearer " + process.env.OPENAI_API_KEY },
      signal: AbortSignal.timeout(20000),
    });
    if (!res.ok) return new Response(null, { status: 502 });
    const { text } = await res.json();
    if (typeof text !== "string" || !text.trim()) return new Response(null, { status: 422 });
    return Response.json({ text: text.trim() }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return new Response(null, { status: 502 });
  }
}
