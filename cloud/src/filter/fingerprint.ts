/**
 * Save pipeline steps 4-5: normalize a filter so cosmetic text changes (comments, spacing,
 * the order of lines inside a rule) don't count, then fingerprint the whole filter and each rule.
 * Rule ORDER is kept: the game uses the first matching rule, so moving a rule is a real change.
 */
import { commentStart, parse, type Block } from "./parse";
import { byText } from "./order";

/** One rule, normalized: action + sorted, comment-free, single-spaced lines. */
export function normalizeBlock(b: Block): string {
  const lines = b.lines
    .map((l) => {
      const c = commentStart(l);
      return (c >= 0 ? l.slice(0, c) : l).trim().replace(/\s+/g, " ");
    })
    .filter(Boolean)
    .sort(byText);
  return [b.action, ...lines].join("\n");
}

/** All rules (in order), normalized. Commented-out rules are ignored. */
export function normalize(text: string): string[] {
  return parse(text)
    .filter((n): n is Block => n.kind === "block" && !n.disabled)
    .map(normalizeBlock);
}

async function sha256(s: string): Promise<string> {
  const d = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
  return `sha256:${[...d].map((b) => b.toString(16).padStart(2, "0")).join("")}`;
}

export interface Fingerprint {
  contentHash: string;
  blockHashes: string[];
}

export async function fingerprint(text: string): Promise<Fingerprint> {
  const blocks = normalize(text);
  const blockHashes = await Promise.all(blocks.map(sha256));
  return { contentHash: await sha256(blocks.join("\n\n")), blockHashes };
}

/** How many rules differ between two fingerprints (order-aware: compares position by position, then extras). */
export function blockDistance(a: string[], b: string[]): number {
  let d = Math.abs(a.length - b.length);
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) if (a[i] !== b[i]) d++;
  return d;
}

/** Rules in `b` that aren't anywhere in `a` (ignores moves); a cheaper near-duplicate measure. */
export function newBlocks(a: string[], b: string[]): number {
  const set = new Set(a);
  return b.filter((h) => !set.has(h)).length;
}
