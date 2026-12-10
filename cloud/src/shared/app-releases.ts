/**
 * What's new in the desktop app, newest first: shown on /desktop/whats-new, which the app's
 * "What's new in the app" button opens. Built from the one changelog (docs/CHANGELOG.md, through
 * changelog-data.ts): every release that shipped an app build, with its entries tagged [App].
 * To add a release, write the changelog; `build` is the installer's number.
 */
import { CHANGELOG } from "./changelog-data";

export interface AppRelease { name: string; build: string; date: string; /** As shown. */ summary: string; changes: string[]; note?: string }

/** "2026-12-10" -> "December 10, 2026". */
export const longDate = (iso: string): string => {
  const [y, m, d] = iso.split("-").map(Number);
  const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  return `${months[(m ?? 1) - 1]} ${d}, ${y}`;
};

export const APP_RELEASES: AppRelease[] = CHANGELOG.filter((r) => r.build).map((r) => ({
  name: r.name,
  build: r.build,
  date: longDate(r.date),
  summary: r.summary,
  changes: r.groups.flatMap((g) => g.items).filter((i) => i.tags.includes("App")).map((i) => i.text),
  ...(r.note ? { note: r.note } : {}),
}));
