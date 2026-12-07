/**
 * NeverSink's CHANGELOG.md → the newest version sections, as plain text (same rules as the
 * desktop app's parser). Sections start with a line like `# **VERSION 0.10.4a** - Clean up`.
 */
export interface ChangeSection {
  title: string;
  lines: string[];
}

export function parseChangelog(text: string, max = 3): ChangeSection[] {
  const clean = (l: string) => l.replace(/\*\*/g, "").trim();
  const out: ChangeSection[] = [];
  for (const line of text.split(/\r?\n/)) {
    const t = line.trim();
    if (t.startsWith("#")) {
      const head = clean(t.replace(/^#+/, ""));
      if (head.toUpperCase().startsWith("VERSION")) {
        if (out.length === max) break;
        out.push({ title: head, lines: [] });
        continue;
      }
      const sec = out[out.length - 1];
      if (sec && head) sec.lines.push(head.replace(/:+$/, "") + ":");
      continue;
    }
    if (!t || /^-+$/.test(t)) continue;
    const sec = out[out.length - 1];
    if (sec) sec.lines.push(clean(t.replace(/^[-*] /, "")));
  }
  return out;
}

/** "VERSION 0.10.4a - Clean up" → "0.10.4a" */
export const versionOf = (title: string) => /VERSION\s+v?([\w.\-]+)/i.exec(title)?.[1] ?? null;
