/**
 * The header of every filter made on PoE2 Filters: the filter's name and version, PoE2 Filters as
 * author, the player as co-author, the site's links and its license notice.
 */

export const SITE = "https://poe2filters.com";
export const DEFAULT_FILTER_VERSION = "0.1.0";

/** What the player can set about their filter (editor › Settings). */
export interface FilterMeta {
  /** Their own version number; starts at 0.1.0. */
  version?: string;
  /** Shown as co-author next to PoE2 Filters. */
  coauthor?: string;
  /** One or two lines about the filter. */
  description?: string;
}


/** The credit CC BY 4.0 asks for, as the owner worded it. */
export const FILTER_CREDIT = "poe2filters.com by Mohamed Moheyeldin";
export const FILTER_LICENSE_URL = "https://creativecommons.org/licenses/by/4.0/";

/**
 * The license of every filter made on poe2filters.com: Creative Commons Attribution 4.0 (CC BY
 * 4.0). It asks for one thing: credit, which this notice carries, so it stays in the file, also
 * in copies and edited versions. (Filters made before this notice changed carry the earlier MIT
 * notice and stay under it: see LICENSING.md.)
 */
export const OWN_LICENSE = [
  `Credit: ${FILTER_CREDIT}`,
  "Copyright (c) 2026 Mohamed Moheyeldin (poe2filters.com)",
  "",
  "This filter is licensed under the Creative Commons Attribution 4.0",
  `International License (CC BY 4.0): ${FILTER_LICENSE_URL}`,
  "",
  "You may use, share and change it, for any purpose, as long as you give credit:",
  "keep this notice in the file, in every copy and edited version, name",
  `"${FILTER_CREDIT}" wherever you publish it, and say`,
  "so if you changed the filter. It comes as it is, without any warranty.",
];

/** Comment-safe text: one line, printable, no leading '#'. */
export const oneLine = (s: string, max = 80) => s.replace(/[\r\n]+/g, " ").replace(/[^\x20-\x7E]/g, "").trim().slice(0, max);

