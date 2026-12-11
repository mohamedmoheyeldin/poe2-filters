/**
 * Loot filter text <-> a list of blocks and raw lines, losslessly: serialize(parse(t)) === t.
 *
 * Each rule carries every rule with its type and tier in the header comment, which is what the
 * editor works with:   Show # %H8 $type->currency $tier->a !currency_a
 * Filters in a poe2filters.com look use our own form (house.ts): Show # [currency A] currency / a
 * Shared by the website editor (bundled for the browser) and the Worker (custom filter sync).
 */

export type Action = "Show" | "Hide" | "Minimal";

export interface Block {
  kind: "block";
  action: Action;
  /** Everything after the action keyword on the header line, e.g. " # $type->currency $tier->a". */
  rest: string;
  type: string | null;
  tier: string | null;
  /** Body lines without the leading indentation. */
  lines: string[];
  /** Original indentation of the body (a tab). */
  indent: string;
  /** Turned off by an edit (e.g. its last item moved away): written out commented. */
  disabled?: boolean;
}

export interface Raw {
  kind: "raw";
  text: string;
}

export type Node = Block | Raw;

const HEADER = /^(Show|Hide|Minimal)\b(.*)$/;

/**
 * poe2filters.com's own header tag (house.ts): "# [group rank] type / tier", the bracket part
 * missing on rules without a group (custom rules).
 */
export const HOUSE_HEADER = /^\s*#\s*(?:\[([a-z]+)(?: ([SABCDEF]))?\] )?([^\s/]+) \/ (\S+)/;

export function tagsOf(rest: string): { type: string | null; tier: string | null } {
  const type = /\$type->(\S+)/.exec(rest);
  const tier = /\$tier->(\S+)/.exec(rest);
  if (!type && !tier) {
    const own = HOUSE_HEADER.exec(rest);
    if (own) return { type: own[3], tier: own[4] };
  }
  return { type: type ? type[1] : null, tier: tier ? tier[1] : null };
}

export function parse(text: string): Node[] {
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  const out: Node[] = [];
  let i = 0;
  while (i < lines.length) {
    const m = HEADER.exec(lines[i]);
    if (!m) {
      out.push({ kind: "raw", text: lines[i] });
      i++;
      continue;
    }
    const block: Block = { kind: "block", action: m[1] as Action, rest: m[2], ...tagsOf(m[2]), lines: [], indent: "\t" };
    i++;
    let first = true;
    while (i < lines.length && /^[ \t]+\S/.test(lines[i])) {
      const ind = /^[ \t]+/.exec(lines[i])![0];
      if (first) block.indent = ind;
      first = false;
      block.lines.push(lines[i].slice(ind.length));
      i++;
    }
    out.push(block);
  }
  return out;
}

export function headerOf(b: Block): string {
  return `${b.action}${b.rest}`;
}

export function blockText(b: Block): string {
  const body = [headerOf(b), ...b.lines.map((l) => b.indent + l)];
  return b.disabled ? body.map((l) => `# ${l.trimStart()}`).join("\n") : body.join("\n");
}

export function serialize(nodes: Node[]): string {
  return nodes.map((n) => (n.kind === "raw" ? n.text : blockText(n))).join("\n");
}

/** Split a line into tokens; "quoted strings" stay one token (without the quotes). */
export function tokens(line: string): string[] {
  const out: string[] = [];
  const re = /"([^"]*)"|(\S+)/g;
  let m: RegExpExecArray | null;
  const hash = commentStart(line);
  const src = hash >= 0 ? line.slice(0, hash) : line;
  while ((m = re.exec(src))) out.push(m[1] !== undefined ? m[1] : m[2]);
  return out;
}

/** Index of a '#' that starts a comment (not inside quotes), or -1. */
export function commentStart(line: string): number {
  let q = false;
  for (let i = 0; i < line.length; i++) {
    if (line[i] === '"') q = !q;
    else if (line[i] === "#" && !q) return i;
  }
  return -1;
}

export function keyword(line: string): string {
  // Hot path (every line of every rule, many times per build): a plain scan, no regex or trim copy.
  let i = 0;
  const n = line.length;
  while (i < n && (line.codePointAt(i) ?? 0) <= 32) i++;
  let j = i;
  while (j < n && (line.codePointAt(j) ?? 0) > 32) j++;
  return line.slice(i, j);
}

const OPS = new Set(["==", "=", "!=", "!", "<", "<=", ">", ">="]);

/** A list condition such as `BaseType == "A" "B"`: operator and values. */
export function listOf(line: string): { kw: string; op: string; values: string[] } {
  const t = tokens(line);
  const kw = t.shift() ?? "";
  // Operators can carry a count, as in `HasExplicitMod >=1 "Merciless"`.
  const op = t.length && (OPS.has(t[0]) || /^(==|=|!=|!|<=|>=|<|>)\d+$/.test(t[0])) ? t.shift()! : "";
  return { kw, op, values: t };
}

export function listLine(kw: string, op: string, values: string[]): string {
  return `${kw}${op ? ` ${op}` : ""} ${values.map((v) => `"${v}"`).join(" ")}`;
}

/** Body line for a keyword, if the block has one (first match). */
export function findLine(b: Block, kw: string): number {
  return b.lines.findIndex((l) => keyword(l) === kw);
}
