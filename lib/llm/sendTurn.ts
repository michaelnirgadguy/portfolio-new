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
}): Promise<SendTurnResult> {
  const { log, userText, syntheticAfterUser, seenVideoIds } = opts;

  // Temporary instructions must not persist into the next turn.
  const persistedLog = [...log, { role: "user", content: userText }];
  const modelInputLog = syntheticAfterUser
    ? [...persistedLog, { role: "user", content: syntheticAfterUser }]
    : persistedLog;

  const started = performance.now();
  const response = await fetch("/api/route", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ input: modelInputLog, seenVideoIds, textOnly: Boolean(syntheticAfterUser) }),
  });
  if (!response.ok) throw new Error(`Mimsy request failed (${response.status})`);

  const { action, videoIds, text, chips, status }: AssistantReply & { status: string } = await response.json();
  if (new URLSearchParams(location.search).has("mimsyTiming")) {
    console.info("MimsyTiming", response.headers.get("x-turn-time"), Math.round(performance.now()-started));
  }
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
