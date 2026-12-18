// A turn is a user message and one self-contained assistant reply.
export function compactLog<T>(log: T[], maxEntries: number): T[] {
  return maxEntries > 0 ? log.slice(-maxEntries) : [];
}
