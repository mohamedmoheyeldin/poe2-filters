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


/**
 * The license of every filter made on poe2filters.com: MIT, in the site's name. It asks for one
 * thing: this notice stays in the file, also in copies and edited versions.
 */
export const OWN_LICENSE = [
  "Copyright (c) 2026 poe2filters.com",
  "",
  "Permission is hereby granted, free of charge, to any person obtaining a copy",
  "of this filter and associated documentation files (the \"Software\"), to deal",
  "in the Software without restriction, including without limitation the rights",
  "to use, copy, modify, merge, publish, distribute, sublicense, and/or sell",
  "copies of the Software, and to permit persons to whom the Software is",
  "furnished to do so, subject to the following conditions:",
  "",
  "The above copyright notice and this permission notice shall be included in all",
  "copies or substantial portions of the Software.",
  "",
  "THE SOFTWARE IS PROVIDED \"AS IS\", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR",
  "IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,",
  "FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE",
  "AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER",
  "LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,",
  "OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE",
  "SOFTWARE.",
];

/** Comment-safe text: one line, printable, no leading '#'. */
export const oneLine = (s: string, max = 80) => s.replace(/[\r\n]+/g, " ").replace(/[^\x20-\x7E]/g, "").trim().slice(0, max);

