// Shared by the player and the spreadsheet catalog import.
// Preserve query strings (including signed tokens), timestamps, and video IDs.
const BUNNY_EMBED_HOST = /^https?:\/\/(?:iframe|player)\.mediadelivery\.net(?=\/embed\/\d+\/[^/?#]+(?:[?#]|$))/i;

/**
 * Return the current Bunny embed URL, or null for another video provider.
 * @param {string} url
 * @returns {string | null}
 */
export function getBunnyEmbedUrl(url) {
  return BUNNY_EMBED_HOST.test(url)
    ? url.replace(BUNNY_EMBED_HOST, "https://player.mediadelivery.net")
    : null;
}
