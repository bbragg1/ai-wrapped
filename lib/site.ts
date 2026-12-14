/** Public address of the site, used in share messages. */
export const SITE_URL = "https://bbragg1.github.io/ai-wrapped";

export interface ShareMessage {
  /** Short line before the link, e.g. "Check out my AI Wrapped!". */
  text: string;
  /** Page the link points to. */
  url: string;
}

/** The full message for text-based shares: the line plus where to make your own. */
export const shareText = (m: ShareMessage) => `${m.text} Make yours at ${m.url}`;
