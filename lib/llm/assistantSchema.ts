const actions = ["none", "show_videos", "show_all_videos", "show_contact_card", "dark_mode", "light_mode"] as const;

export type AssistantReply = {
  action: (typeof actions)[number];
  videoIds: string[];
  text: string;
  chips: string[];
};

export function assistantReplySchema(ids: string[], textOnly: boolean) {
  return {
    type: "object",
    additionalProperties: false,
    properties: {
      action: { type: "string", enum: textOnly ? ["none"] : [...actions] },
      videoIds: {
        type: "array",
        items: ids.length ? { type: "string", enum: ids } : { type: "string" },
      },
      text: { type: "string" },
      chips: { type: "array", items: { type: "string" }, minItems: 3, maxItems: 3 },
    },
    required: ["action", "videoIds", "text", "chips"],
  };
}

export function parseReply(raw: string, ids: string[], textOnly: boolean): AssistantReply {
  const reply: AssistantReply = JSON.parse(raw);
  if (
    !actions.includes(reply.action) || !Array.isArray(reply.videoIds) ||
    typeof reply.text !== "string" || !reply.text.trim() ||
    !Array.isArray(reply.chips) || reply.chips.length !== 3 ||
    !reply.chips.every(chip => typeof chip === "string" && chip.trim())
  ) throw new Error("Invalid assistant reply");

  const action = textOnly ? "none" : reply.action;
  const videoIds = action === "show_videos"
    ? Array.from(new Set(reply.videoIds.filter(id => ids.includes(id))))
    : [];
  if (action === "show_videos" && !videoIds.length) throw new Error("No matching video");
  return { action, videoIds, text: reply.text.trim(), chips: reply.chips.map(chip => chip.trim()) };
}

// The strict schema emits action and videoIds first. Only act on a complete
// array with one known ID. Unexpected formatting falls back to the final reply.
export function readVideoSelection(prefix: string, ids: string[]): string | undefined {
  const end = prefix.indexOf("]");
  if (end < 0) return;
  try {
    const partial = JSON.parse(prefix.slice(0, end + 1) + "}");
    if (partial.action === "show_videos" && Array.isArray(partial.videoIds) &&
        partial.videoIds.length === 1 && ids.includes(partial.videoIds[0])) {
      return partial.videoIds[0];
    }
  } catch {
    // Incomplete or unrecognized prefix.
  }
}
