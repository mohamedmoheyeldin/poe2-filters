#!/usr/bin/env node
/**
 * Builds the design tokens (design/tokens/*.tokens.json, DTCG 2025.10 format) into the CSS the
 * website and the desktop app read, plus a JSON list the /design page shows.
 *
 *   node design/build-tokens.mjs           write every output
 *   node design/build-tokens.mjs --check   fail if an output is out of date, a reference is broken,
 *                                           or a text/background pair is below its contrast minimum
 *
 * Outputs (never edit these by hand):
 *   cloud/public/tokens.css        the site: React pages, editor, dashboard, plain pages
 *   ui/tokens.css                  the desktop app (also carries the app's own tier)
 *   web/src/generated/tokens.json  the token reference on /design
 *
 * No dependencies: plain Node 18+.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const TIERS = ["primitive", "semantic", "component"];
const PREFIX = "--p2-";
const EXT = "com.poe2filters";

/* ---------- Load and flatten ---------- */

const tokens = new Map(); // path -> token
const groups = []; // for section comments: { path, tier, description }
const errors = [];
let contrastPairs = [];

function isToken(node) {
  return node && typeof node === "object" && "$value" in node;
}

function walk(node, tier, trail, nameTrail, inheritedType) {
  const type = node.$type ?? inheritedType;
  if (isToken(node)) {
    const p = trail.join(".");
    const ext = node.$extensions?.[EXT] ?? {};
    tokens.set(p, {
      path: p,
      tier,
      declaredType: node.$type ?? inheritedType,
      value: node.$value,
      description: node.$description ?? "",
      deprecated: node.$deprecated ?? false,
      ext,
      css: ext.cssName ?? PREFIX + nameTrail.join("-"),
    });
    return;
  }
  if (trail.length) groups.push({ path: trail.join("."), tier, description: node.$description ?? "" });
  for (const [key, child] of Object.entries(node)) {
    if (key.startsWith("$")) continue;
    if (/[{}.]/.test(key)) errors.push(`${[...trail, key].join(".")}: names can't contain { } or .`);
    const omit = child?.$extensions?.[EXT]?.omitFromName === true;
    walk(child, tier, [...trail, key], omit ? nameTrail : [...nameTrail, key], type);
  }
}

for (const tier of TIERS) {
  const file = path.join(ROOT, "design/tokens", `${tier}.tokens.json`);
  const doc = JSON.parse(fs.readFileSync(file, "utf8"));
  walk(doc, tier, [], [], undefined);
  const pairs = doc.$extensions?.[EXT]?.contrast;
  if (pairs) contrastPairs = contrastPairs.concat(pairs);
}

/* ---------- References and types ---------- */

const REF = /^\{([^{}]+)\}$/;
const refOf = (v) => (typeof v === "string" ? v.match(REF)?.[1] : undefined);

function target(ref, from) {
  const t = tokens.get(ref);
  if (!t) errors.push(`${from}: {${ref}} doesn't exist`);
  return t;
}

function typeOf(t, seen = new Set()) {
  if (t.declaredType) return t.declaredType;
  const r = refOf(t.value);
  if (r && !seen.has(t.path)) {
    seen.add(t.path);
    const u = target(r, t.path);
    if (u) return typeOf(u, seen);
  }
  errors.push(`${t.path}: no $type`);
  return "unknown";
}

/** The final value with every reference followed (for contrast and the docs). */
function resolve(v, from, depth = 0) {
  if (depth > 20) {
    errors.push(`${from}: reference loop`);
    return null;
  }
  const r = refOf(v);
  if (r) {
    const t = target(r, from);
    return t ? resolve(t.value, t.path, depth + 1) : null;
  }
  if (Array.isArray(v)) return v.map((x) => resolve(x, from, depth));
  if (v && typeof v === "object" && !("colorSpace" in v) && !("unit" in v)) {
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, resolve(x, from, depth)]));
  }
  return v;
}

/* ---------- CSS values ---------- */

const GENERIC_FONTS = new Set(["serif", "sans-serif", "monospace", "cursive", "fantasy", "system-ui", "ui-monospace", "ui-serif", "ui-sans-serif", "-apple-system"]);

function hexToRgb(hex) {
  const n = Number.parseInt(hex.slice(1, 7), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function cssColor(c) {
  const hex = c.hex ?? "#" + c.components.map((x) => Math.round(x * 255).toString(16).padStart(2, "0")).join("");
  const a = c.alpha ?? 1;
  if (a === 1) return hex.toLowerCase();
  return `rgba(${hexToRgb(hex).join(", ")}, ${a})`;
}

function cssFonts(list) {
  return (Array.isArray(list) ? list : [list]).map((f) => (GENERIC_FONTS.has(f) || !/\s/.test(f) ? f : `"${f}"`)).join(", ");
}

/** A value as CSS. References stay live as var(--p2-…) so the cascade still works. */
function css(v, type, from) {
  const r = refOf(v);
  if (r) {
    const t = target(r, from);
    return t ? `var(${t.css})` : "/* broken */";
  }
  switch (type) {
    case "color":
      return cssColor(v);
    case "dimension":
    case "duration":
      return `${v.value}${v.unit}`;
    case "number":
    case "fontWeight":
      return String(v);
    case "fontFamily":
      return cssFonts(v);
    case "cubicBezier":
      return `cubic-bezier(${v.join(", ")})`;
    case "shadow":
      return (Array.isArray(v) ? v : [v])
        .map((s) => [s.inset ? "inset" : "", css(s.offsetX, "dimension", from), css(s.offsetY, "dimension", from), css(s.blur, "dimension", from), css(s.spread, "dimension", from), css(s.color, "color", from)].filter(Boolean).join(" "))
        .join(", ");
    case "gradient": {
      const t = tokens.get(from);
      const stops = v.map((s) => `${css(s.color, "color", from)} ${Math.round(s.position * 100)}%`).join(", ");
      if (t?.ext.radial) return `radial-gradient(${t.ext.radial}, ${stops})`;
      return t?.ext.angle ? `linear-gradient(${t.ext.angle}, ${stops})` : `linear-gradient(${stops})`;
    }
    case "typography":
      return `${css(v.fontWeight, "fontWeight", from)} ${css(v.fontSize, "dimension", from)}/${css(v.lineHeight, "number", from)} ${css(v.fontFamily, "fontFamily", from)}`;
    default:
      errors.push(`${from}: can't write type ${type} as CSS`);
      return "";
  }
}

/* ---------- Contrast (WCAG 2.2) ---------- */

function luminance([r, g, b]) {
  const f = (c) => {
    c /= 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}

function rgbOf(path) {
  const v = resolve(`{${path}}`, "contrast");
  if (!v?.hex && !v?.components) return null;
  return { rgb: v.hex ? hexToRgb(v.hex) : v.components.map((x) => Math.round(x * 255)), a: v.alpha ?? 1 };
}

const contrast = contrastPairs.map(([fg, bg, min, label, known]) => {
  const f = rgbOf(fg);
  const b = rgbOf(bg);
  if (!f || !b) return { fg, bg, min, label, known: known ?? null, ratio: 0, pass: false };
  const mixed = f.rgb.map((c, i) => c * f.a + b.rgb[i] * (1 - f.a)); // a see-through color over its background
  // A pair may carry a fifth item, a note on a known failure: it is reported but does not fail the check.
  const [l1, l2] = [luminance(mixed), luminance(b.rgb)].sort((x, y) => y - x);
  const ratio = Math.round(((l1 + 0.05) / (l2 + 0.05)) * 100) / 100;
  return { fg, bg, min, label, known: known ?? null, ratio, pass: ratio >= min };
});

/* ---------- Outputs ---------- */

const list = [...tokens.values()].map((t) => {
  const type = typeOf(t);
  return { ...t, type, cssValue: css(t.value, type, t.path) };
});

const aliasedBy = {};
for (const t of list) {
  const r = refOf(t.value);
  if (r) (aliasedBy[r] ??= []).push(t.path);
}

const HEADER = (what) => `/*
 * PoE2 Filters design tokens${what}.
 * GENERATED from design/tokens/*.tokens.json by design/build-tokens.mjs. Do not edit this file:
 * change the JSON, then run \`node design/build-tokens.mjs\`. Rules: docs/design-system/README.md.
 *
 * Tiers: primitives (raw palette and scales), semantic (what a value is for: use these in pages),
 * components (one piece's own sizes and looks).
 */
`;

function cssFile(what, include) {
  let out = HEADER(what) + ":root {\n";
  let lastGroup = "";
  for (const tier of TIERS) {
    out += `\n  /* ===== ${tier[0].toUpperCase() + tier.slice(1)} ===== */\n`;
    for (const t of list.filter((x) => x.tier === tier && include(x))) {
      const group = t.path.split(".").slice(0, -1).join(".");
      if (group !== lastGroup) {
        const g = groups.find((x) => x.path === group);
        out += `\n  /* ${group}${g?.description ? `: ${g.description}` : ""} */\n`;
        lastGroup = group;
      }
      const note = t.description ? ` /* ${t.description.replaceAll("*/", "")} */` : "";
      out += `  ${t.css}: ${t.cssValue};${note}\n`;
    }
  }
  return out + "}\n";
}

const isApp = (t) => t.path === "app" || t.path.startsWith("app.");
const outputs = {
  "cloud/public/tokens.css": cssFile(": the one source for how the whole site looks", (t) => !isApp(t)),
  "ui/tokens.css": cssFile(" for the desktop app (the site's tokens plus the app's own tier)", () => true),
  "web/src/generated/tokens.json":
    JSON.stringify(
      {
        generatedFrom: "design/tokens/*.tokens.json",
        tokens: list.map((t) => ({
          path: t.path,
          tier: t.tier,
          type: t.type,
          css: t.css,
          value: t.cssValue,
          resolved: refOf(t.value) ? css(resolve(t.value, t.path), t.type, t.path) : t.cssValue,
          alias: refOf(t.value) ?? null,
          aliasedBy: aliasedBy[t.path] ?? [],
          description: t.description,
          app: isApp(t),
        })),
        groups: groups.map((g) => ({ path: g.path, tier: g.tier, description: g.description })),
        contrast,
      },
      null,
      1,
    ) + "\n",
};

/* ---------- Write or check ---------- */

const check = process.argv.includes("--check");
const ids = new Map();
for (const t of list) {
  if (ids.has(t.css)) errors.push(`${t.path} and ${ids.get(t.css)} both become ${t.css}`);
  ids.set(t.css, t.path);
}
for (const c of contrast.filter((x) => !x.pass && x.known)) console.warn(`! contrast: ${c.fg} on ${c.bg} is ${c.ratio}:1 (${c.known})`);
for (const c of contrast.filter((x) => !x.pass && !x.known)) errors.push(`contrast: ${c.fg} on ${c.bg} is ${c.ratio}:1, needs ${c.min}:1 (${c.label})`);

let stale = 0;
for (const [rel, content] of Object.entries(outputs)) {
  const file = path.join(ROOT, rel);
  let now = null;
  try {
    now = fs.readFileSync(file, "utf8");
  } catch (e) {
    if (e.code !== "ENOENT") throw e;
  }
  if (now === content) continue;
  if (check) {
    errors.push(`${rel} is out of date: run node design/build-tokens.mjs`);
    stale++;
  } else {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, content);
    console.log(`wrote ${rel}`);
  }
}

if (errors.length) {
  console.error(errors.map((e) => `✗ ${e}`).join("\n"));
  process.exit(1);
}
console.log(`${list.length} tokens, ${contrast.filter((c) => c.pass).length} of ${contrast.length} contrast pairs pass${check ? ", outputs up to date" : ""}.`);
