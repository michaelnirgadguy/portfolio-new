import type { AssistantReply } from "./assistantSchema";

export type SendTurnResult = {
  text: string;
  chips: string[];
  nextLog: any[];
  pendingVideoQueues: string[][];
  showAllVideos: boolean;
  darkModeEnabled: boolean | null;
  showContactCard: boolean;
  responseStatus: string;
  statusDetails?: unknown;
};

export async function sendTurn(opts: {
  log: any[];
  userText: string;
  syntheticAfterUser?: string;
  seenVideoIds?: string[];
  onVideo?: (id: string) => void;
}): Promise<SendTurnResult> {
  const { log, userText, syntheticAfterUser, seenVideoIds } = opts;

  // Temporary instructions must not persist into the next turn.
  const persistedLog = [...log, { role: "user", content: userText }];
  const modelInputLog = syntheticAfterUser
    ? [...persistedLog, { role: "user", content: syntheticAfterUser }]
    : persistedLog;

  const response = await fetch("/api/route", {
    method: "POST",
    headers: { "content-type": "application/json", accept: opts.onVideo ? "application/x-ndjson" : "application/json" },
    body: JSON.stringify({ input: modelInputLog, seenVideoIds, textOnly: Boolean(syntheticAfterUser) }),
  });
  if (typeof window !== "undefined" && location.search.includes("mimsyTrial")) {
    console.info("Trial model", response.headers.get("x-mimsy-model"));
  }
  if (!response.ok) throw new Error(`Mimsy request failed (${response.status})`);

  const { action, videoIds, text, chips, status } = await readTurn(response, opts.onVideo);
  const assistant = { role: "assistant", content: JSON.stringify({ action, videoIds, text, chips }) };
  return {
    text,
    chips,
    nextLog: [...persistedLog, assistant],
    pendingVideoQueues: action === "show_videos" ? [videoIds] : [],
    showAllVideos: action === "show_all_videos",
    showContactCard: action === "show_contact_card",
    darkModeEnabled: action === "dark_mode" ? true : action === "light_mode" ? false : null,
    responseStatus: status,
  };
}

type CompletedTurn = AssistantReply & { status: string };

async function readTurn(response: Response, onVideo?: (id: string) => void): Promise<CompletedTurn> {
  if (!response.headers.get("content-type")?.includes("application/x-ndjson")) {
    return response.json();
  }
  if (!response.body) throw new Error("Missing response stream");
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) throw new Error("Incomplete Mimsy turn");
      buffer += decoder.decode(value, { stream: true });
      let end;
      while ((end = buffer.indexOf("\n")) >= 0) {
        const event = JSON.parse(buffer.slice(0, end));
        buffer = buffer.slice(end + 1);
        if (event.status === "completed") return event;
        if (event.error) throw new Error("Mimsy stream failed");
        if (typeof event.video === "string") onVideo?.(event.video);
      }
    }
  } finally {
    reader.releaseLock();
  }
}
