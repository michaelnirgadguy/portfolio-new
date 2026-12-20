import { trialModel } from "@/lib/llm/modelTrial";
// app/api/route/route.ts
import { NextRequest } from "next/server";
import { promises as fs } from "fs";
import path from "path";
import { client } from "@/lib/openai";
import { getVideoCatalog } from "@/lib/videoCatalog";
import { assistantReplySchema, parseReply, readVideoSelection } from "@/lib/llm/assistantSchema";

export const runtime = "nodejs";
const OPENAI_TIMEOUT_MS = 20000;

function isTimeoutError(error: unknown): boolean {
  if (!error || typeof error !== "object") {
    return false;
  }

  const err = error as { name?: string; code?: string; message?: string };
  return (
    err.name === "AbortError" ||
    err.code === "ETIMEDOUT" ||
    Boolean(err.message && err.message.toLowerCase().includes("timeout"))
  );
}

// Load system prompt
async function loadSystemPrompt(): Promise<string> {
  const p = path.join(process.cwd(), "lib", "llm", "prompts", "system.txt");
  return fs.readFile(p, "utf8");
}

// Load examples prompt
async function loadExamplesPrompt(): Promise<string> {
  const p = path.join(process.cwd(), "lib", "llm", "prompts", "examples.txt");
  return fs.readFile(p, "utf8");
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json().catch(() => ({}))) as {
      text?: string;
      input?: any[];
      seenVideoIds?: unknown;
      textOnly?: boolean;
    };

    const seenVideoIds = Array.isArray(body.seenVideoIds)
      ? body.seenVideoIds.filter((id): id is string => typeof id === "string" && id.trim().length > 0)
      : [];

    const watchedVideosBlock = `
# Seen Videos
The user has already watched: ${seenVideoIds.length ? seenVideoIds.join(", ") : "none"}
prefer showing videos the user hasn't seen yet.
`;

    const [system, examples, videos] = await Promise.all([
      loadSystemPrompt(), loadExamplesPrompt(), getVideoCatalog(),
    ]);
    const ids = videos.map(video => video.id);
    const textOnly = body.textOnly === true;
    const thinCatalog = videos.map(
      ({ url, thumbnail, long_description, related_ids, ...rest }) => rest
    );

    const catalogBlock = `
# Full video catalog (use ONLY these ids)
${JSON.stringify(thinCatalog)}
`;

    // Build final instructions:
    // 1. system role + rules
    // 2. catalog of valid videos
    // 3. examples of how to behave
    const fullInstructions = `
${system}

${catalogBlock}

# Examples / style guidance
${examples}

${watchedVideosBlock}
${textOnly ? "This is a commentary turn. Use action none and empty videoIds." : ""}
`.trim();

    // Build the input list the model expects
    let input_list: any[] | null = null;

    if (Array.isArray(body.input) && body.input.length > 0) {
      // Client supplied the full running log (best practice)
      input_list = body.input;
    } else {
      // First user turn (simple case)
      const userText = (body?.text ?? "").toString().trim();
      input_list = [
        { role: "user", content: userText || "Show me a cool video." },
      ];
    }

    // Call the model using the running log
    let resp;
    const openAiController = new AbortController();
    const openAiTimeout = setTimeout(
      () => openAiController.abort(),
      OPENAI_TIMEOUT_MS
    );

    const chosen = trialModel(req);
    // The installed SDK predates the "none" effort, but forwards request fields.
const noReasoning: Record<string, unknown> = { reasoning: { effort: "none" } } as const;
    const params = {
      model: chosen || "gpt-4.1-mini",
      ...(chosen ? noReasoning : {}),
      instructions: fullInstructions,
      input: input_list,
      text: {
        format: {
          type: "json_schema" as const,
          name: "assistant_reply",
          strict: true,
          schema: assistantReplySchema(ids, textOnly),
        },
      },
    };
    const options = { timeout: OPENAI_TIMEOUT_MS, signal: openAiController.signal };

    // Older clients and commentary turns still use the original JSON response.
    if (!textOnly && req.headers.get("accept") === "application/x-ndjson") {
      const encoder = new TextEncoder();
      const bodyStream = new ReadableStream<Uint8Array>({
        async start(controller) {
          function send(event: unknown) {
            controller.enqueue(encoder.encode(JSON.stringify(event) + "\n"));
          }
          try {
            const events = await client.responses.create({ ...params, stream: true }, options);
            let raw = "";
            let checked = false;
            for await (const event of events) {
              if (event.type === "response.output_text.delta") {
                raw += event.delta;
                if (!checked && raw.includes("]")) {
                  checked = true;
                  const video = readVideoSelection(raw, ids);
                  if (video) send({ video });
                }
              } else if (event.type === "response.completed") {
                const reply = parseReply(raw, ids, false);
                send({ ...reply, status: "completed" });
                controller.close();
                return;
              }
            }
            throw new Error("Missing completed event");
          } catch {
            if (!openAiController.signal.aborted || controller.desiredSize !== null) {
              send({ error: "Incomplete reply" });
              controller.close();
            }
          } finally {
            clearTimeout(openAiTimeout);
          }
        },
        cancel() {
          openAiController.abort();
        },
      });
      return new Response(bodyStream, {
        headers: {
          "Content-Type": "application/x-ndjson; charset=utf-8",
          "Cache-Control": "no-store, no-transform",
          "x-mimsy-model": params.model,
          "X-Content-Type-Options": "nosniff",
        },
      });
    }

    try {
      resp = await client.responses.create(params, options);
    } catch (err: any) {
      if (isTimeoutError(err)) {
        console.warn(
          `⏱️ Timeout while calling OpenAI responses.create after ${OPENAI_TIMEOUT_MS}ms`
        );
        return new Response(
          JSON.stringify({
            error: "Upstream Timeout",
            dependency: "openai",
            timeoutMs: OPENAI_TIMEOUT_MS,
          }),
          { status: 504, headers: { "content-type": "application/json" } }
        );
      }
      throw err;
    } finally {
      clearTimeout(openAiTimeout);
    }

    if (resp.status !== "completed" || !resp.output_text) {
      return Response.json({ error: "Incomplete assistant reply" }, { status: 502 });
    }
    const reply = parseReply(resp.output_text, ids, textOnly);
    return Response.json({ ...reply, status: resp.status });
  } catch (err: any) {
    console.error("❌ /api/route error:", err);
    return new Response(
      JSON.stringify({
        error: "Internal Server Error",
      }),
      { status: 500, headers: { "content-type": "application/json" } }
    );
  }
}
