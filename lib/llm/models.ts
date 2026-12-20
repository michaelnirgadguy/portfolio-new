// Keep the streaming chat and five-line intro fast. SDK 4.x predates the none effort.
export const mimsyModel = {
  model: "gpt-6-luna",
  ...({ reasoning: { effort: "none" } } as Record<string, unknown>),
};
