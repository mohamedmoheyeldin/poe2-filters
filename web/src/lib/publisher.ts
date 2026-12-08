/**
 * The publisher key in this browser (master plan section 2, Phase A). The editor and every page
 * share it (same site, same storage). The key is the only way to edit or remove your filters.
 */

export interface Publisher {
  id: string;
  displayName: string;
  tag: string;
  avatar: string;
  verified: boolean;
  createdAt?: number;
  /** A few lines about them (plain text, at most 280 characters). */
  bio?: string;
  /** Up to three https links: a stream, a build guide, a video channel. */
  links?: string[];
}
export const BIO_MAX = 280;
export const LINKS_MAX = 3;

/** "twitch.tv/ziggy" -> "Twitch": a friendly name for well-known sites, else the bare host. */
const SITE_NAMES: Record<string, string> = {
  "twitch.tv": "Twitch", "youtube.com": "YouTube", "youtu.be": "YouTube", "github.com": "GitHub", "discord.gg": "Discord",
  "discord.com": "Discord", "x.com": "X", "twitter.com": "X", "reddit.com": "Reddit", "kick.com": "Kick",
  "a guide": "a guide", "a guide": "a guide", "the price source": "the price source", "pathofexile.com": "pathofexile.com",
  "bsky.app": "Bluesky", "tiktok.com": "TikTok", "patreon.com": "Patreon", "ko-fi.com": "Ko-fi",
};
export function linkLabel(href: string): string {
  try {
    const host = new URL(href).hostname.replace(/^www\./, "");
    const known = Object.keys(SITE_NAMES).find((h) => host === h || host.endsWith(`.${h}`));
    return known ? SITE_NAMES[known] : host;
  } catch {
    return href;
  }
}
export interface SavedPublisher {
  key: string;
  publisher: Publisher;
  backedUp?: boolean;
}

export const PUBLISHER_LS = "poe2f.publisher";
export const KEY_RE = /^p2fk_[A-Za-z0-9_-]{43}$/;

export function savedPublisher(): SavedPublisher | null {
  try {
    const v = JSON.parse(localStorage.getItem(PUBLISHER_LS) || "null") as SavedPublisher | null;
    return v && KEY_RE.test(v.key) ? v : null;
  } catch {
    return null;
  }
}

export function savePublisher(v: SavedPublisher): void {
  localStorage.setItem(PUBLISHER_LS, JSON.stringify(v));
}

export function forgetPublisher(): void {
  localStorage.removeItem(PUBLISHER_LS);
}

/** "Ziggy #4f2a" */
export const publisherLabel = (p: { displayName: string; tag: string }) => `${p.displayName} #${p.tag}`;

/** The backup file: plain text, so it's readable and can be pasted back in. */
export function backupFile(v: SavedPublisher): string {
  return [
    "PoE2 Filters publisher key",
    "",
    `Publisher: ${publisherLabel(v.publisher)}`,
    `Key: ${v.key}`,
    "",
    "Keep this file private. Anyone with the key can publish new versions of your filters or remove them.",
    "Another browser: open poe2filters.com/publisher and choose \"Use a key I already have\", then paste the key (or this whole file).",
    "The PoE2 Filters desktop app: paste the key into its Publisher Key panel. The app keeps it in your system keychain.",
    "If you lose it, nobody can give it back: you'd have to make a new publisher profile.",
    "",
  ].join("\n");
}

/** Finds a key in pasted text (the whole backup file works too). */
export const keyFromText = (text: string) => /p2fk_[A-Za-z0-9_-]{43}/.exec(text)?.[0] ?? null;
