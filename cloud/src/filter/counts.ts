/**
 * How many ready-made filters the site really has, for headlines. Every number is counted from
 * the lists the filters are built from, so it is always true: a look is one card on /filters, and
 * each look comes in every strictness, for every class (or any class), in every text size.
 */
import { CLASS_WEAPONS, STRICTNESS } from "../shared/lists";
import { TEMPLATES } from "./template";

/** Text sizes a main filter can be built in: how far every label's font size moves. */
export const TEXT_SIZES = { small: -4, default: 0, large: 4, xlarge: 8 } as const;
export type TextSize = keyof typeof TEXT_SIZES;
export const TEXT_SIZE_NAMES: Record<TextSize, string> = { small: "Small", default: "Standard", large: "Large", xlarge: "Extra large" };
export const textSizeOf = (v: string | undefined | null): TextSize => (v && v in TEXT_SIZES ? (v as TextSize) : "default");

export interface FilterCounts {
  /** Looks: one card each on /filters. */
  looks: number;
  strictness: number;
  /** Class choices, "any class" included. */
  classes: number;
  sizes: number;
  /** looks x strictness x class choices: every one a different set of rules and colors. */
  filters: number;
  /** The same, in every text size. */
  variants: number;
}

export function filterCounts(): FilterCounts {
  const looks = TEMPLATES.length;
  const strictness = STRICTNESS.length;
  const classes = Object.keys(CLASS_WEAPONS).length + 1;
  const sizes = Object.keys(TEXT_SIZES).length;
  const filters = looks * strictness * classes;
  return { looks, strictness, classes, sizes, filters, variants: filters * sizes };
}

/** "19,000+": a count rounded down to a number that stays true as looks are added. */
export function roundedDown(n: number): string {
  const step = n >= 10000 ? 1000 : n >= 1000 ? 100 : 10;
  return `${(Math.floor(n / step) * step).toLocaleString("en-US")}+`;
}
