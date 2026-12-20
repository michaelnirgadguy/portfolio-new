import { mimsyModel } from "@/lib/llm/models";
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

    const params = {
      ...mimsyModel,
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
    const completion = await client.responses.create(params, { timeout: 10000, maxRetries: 0 });
    if (completion.status !== "completed" || !completion.output_text) throw new Error("Missing intro");
    const { title, script } = JSON.parse(completion.output_text);
    return NextResponse.json({ title, script, text: completion.output_text });
  } catch {
    return NextResponse.json({ error: "Failed to generate Act1 output" }, { status: 500 });
  }
}
