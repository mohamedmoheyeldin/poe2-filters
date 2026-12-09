/**
 * The header of every filter made on PoE2 Filters. NeverSink's own header (his version, his links,
 * his Patreon) is replaced with ours: the filter's name and version, PoE2 Filters as author, the
 * player as co-author, and our links. NeverSink's filter is MIT-licensed, so his copyright line and
 * the license text stay in the header, in the "Based on" section. Unchanged NeverSink downloads
 * (the desktop app's plain filters) keep his original header; this is only for filters made here.
 */
import type { Node } from "./parse";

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

const LINE = "#===============================================================================================================";
const SUB = "#------------------------------------";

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

export const NEVERSINK_MIT = [
  "Copyright (c) 2026 NeverSink",
  "",
  "Permission is hereby granted, free of charge, to any person obtaining a copy",
  "of this software and associated documentation files (the \"Software\"), to deal",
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

/** Where NeverSink's header ends: its leading comment block, up to the first blank line. */
export function neverSinkHeaderEnd(nodes: Node[]): number {
  if (nodes[0]?.kind !== "raw" || !nodes[0].text.startsWith("#==")) return -1;
  let i = 0;
  while (i < nodes.length && nodes[i].kind === "raw" && (nodes[i] as { text: string }).text.trim() !== "") {
    if (!(nodes[i] as { text: string }).text.startsWith("#")) return -1;
    i++;
  }
  const head = nodes.slice(0, i).map((n) => (n as { text: string }).text).join("\n");
  return /NeverSink/i.test(head) && /^#\s*VERSION:/m.test(head) ? i : -1;
}

export const neverSinkField = (head: string, key: string) => new RegExp(`^#\\s*${key}:\\s*(.+)$`, "m").exec(head)?.[1].trim() ?? "";

/** Replace NeverSink's header with ours. Returns the nodes unchanged if the header isn't his. */
/** "Original filter by NeverSink, customized by Exile with poe2filters.com": NeverSink's look, with any edits. */
export function customizedLine(coauthor?: string | null): string {
  const who = oneLine(coauthor ?? "", 40);
  return `Original filter by NeverSink, customized ${who ? `by ${who} ` : ""}with poe2filters.com`;
}

export function brandHeader(nodes: Node[], name: string | undefined, meta: FilterMeta = {}): Node[] {
  const end = neverSinkHeaderEnd(nodes);
  if (end < 0) return nodes;
  const old = nodes.slice(0, end).map((n) => (n as { text: string }).text).join("\n");
  const title = oneLine(name || "My filter", 64) || "My filter";
  const version = oneLine(meta.version || DEFAULT_FILTER_VERSION, 20) || DEFAULT_FILTER_VERSION;
  const coauthor = oneLine(meta.coauthor ?? "", 40);
  const description = oneLine(meta.description ?? "", 200);
  const nsVersion = neverSinkField(old, "VERSION");
  const lines = [
    LINE,
    `# ${title} - Path of Exile 2 loot filter`,
    `# ${customizedLine(coauthor)}`,
    LINE,
    `# NAME:       ${title}`,
    `# VERSION:    ${version}`,
    `# ORIGINAL:   NeverSink's Indepth Loot Filter${nsVersion ? ` ${nsVersion}` : ""}, by NeverSink (MIT license, see the end of this header)`,
    `# CUSTOMIZED: ${coauthor ? `by ${coauthor} ` : ""}with poe2filters.com (${SITE})`,
    `# TYPE:       ${neverSinkField(old, "TYPE")}`,
    `# STYLE:      ${neverSinkField(old, "STYLE")}`,
    ...(description ? ["#", `# ${description}`] : []),
    "#",
    SUB,
    "# LINKS",
    SUB,
    "#",
    `# CUSTOMIZE THIS FILTER ON:   ${SITE}/editor`,
    `# MORE FILTERS:               ${SITE}/filters`,
    `# KEEP IT UP TO DATE:         the free PoE2 Filters desktop app, ${SITE}/#download`,
    "#",
    SUB,
    "# INSTALLATION / UPDATE",
    SUB,
    "#",
    "# 1) Put this file into the folder: %userprofile%/Documents/My Games/Path of Exile 2/",
    "# 2) In game: Escape -> Options -> UI -> scroll down -> pick the filter in the dropdown",
    "# The PoE2 Filters desktop app can do both for you and keep the filter up to date.",
    "#",
    SUB,
    "# CONTACT",
    SUB,
    "#",
    `# Questions, bugs and ideas: ${SITE}/contact`,
    "#",
    SUB,
    "# BASED ON NEVERSINK'S FILTER (MIT LICENSE)",
    SUB,
    "#",
    "# The rules this filter starts from are NeverSink's Indepth Loot Filter for Path of Exile 2:",
    "# https://github.com/NeverSinkDev/NeverSink-Filter-for-PoE2",
    "#",
    ...NEVERSINK_MIT.map((l) => (l ? `# ${l}` : "#")),
  ];
  return [...lines.map((text): Node => ({ kind: "raw", text })), ...nodes.slice(end)];
}
