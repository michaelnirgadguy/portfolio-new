import { trialModel } from "@/lib/llm/modelTrial";
import { NextResponse } from "next/server";
import { promises as fs } from "fs";
import path from "path";
import { client } from "@/lib/openai";

export const runtime = "nodejs";

export async function POST(req: Request) {
  try {
    const { idea } = ((await req.json().catch(() => ({}))) || {}) as {
      idea?: string;
    };

    const promptPath = path.join(process.cwd(), "lib/llm/prompts/act1.txt");
    const systemPrompt = await fs.readFile(promptPath, "utf-8");

    const chosen = trialModel(req);
    if (chosen) {
      // The installed SDK predates the "none" effort, but forwards request fields.
const noReasoning: Record<string, unknown> = { reasoning: { effort: "none" } } as const;
      const params = {
        model: chosen,
        instructions: systemPrompt,
        input: idea || "A surprise film",
        max_output_tokens: 400,
        text: {
          format: {
            type: "json_schema" as const,
            name: "intro",
            strict: true,
            schema: {
              type: "object", additionalProperties: false,
              properties: {
                title: { type: "string" },
                script: { type: "array", items: { type: "string" }, minItems: 5, maxItems: 5 },
              },
              required: ["title", "script"],
            },
          },
        },
      };
      const completion = await client.responses.create({ ...params, ...noReasoning }, { timeout: 10000, maxRetries: 0 });
      if (completion.status !== "completed" || !completion.output_text) throw new Error("Missing intro");
      const { title, script } = JSON.parse(completion.output_text);
      return NextResponse.json({ title, script, text: completion.output_text }, { headers: { "x-mimsy-model": chosen } });
    }
    const completion = await client.chat.completions.create({
      model: "gpt-4o-mini",
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: idea || "" },
      ],
      temperature: 0.9,
      max_tokens: 300,
    });

    const raw = completion.choices[0]?.message?.content?.trim() || "";

    let title = "";
    let script: string[] = [];

    try {
      const parsed = JSON.parse(raw);
      if (typeof parsed?.title === "string") {
        title = parsed.title.trim();
      }

      if (Array.isArray(parsed?.script)) {
        script = parsed.script
          .map((line: any) => String(line).trim())
          .filter(Boolean);
      }
    } catch (err) {
      console.warn("Act1 JSON parse error", err);
    }

    if (!script.length && raw) {
      script = raw
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean);
    }

    return NextResponse.json({ title, script, text: raw });
  } catch (err) {
    console.error("Act1 API error", err);
    return NextResponse.json({ error: "Failed to generate Act1 output" }, { status: 500 });
  }
}
