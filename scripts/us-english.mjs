#!/usr/bin/env node
/**
 * Keeps every word we write in US English (color, center, license, customize, leveling, ...).
 *
 *   node scripts/us-english.mjs          list British spellings, exit 1 if any (CI runs this)
 *   node scripts/us-english.mjs --fix    rewrite them in place
 *
 * What it leaves alone, on purpose:
 * - Game and filter terms spelled a fixed way: "Armour"/"Body Armours", BaseArmour,
 *   BaseDefencePercentile, Sceptres, the game's colour keyword "Grey" (MinimapIcon 1 Grey).
 *   Capitalized Armour/Armours and Grey are never touched; lowercase prose is.
 * - Code: words inside identifiers (GAME_COLOURS, colourDist, aria-labelledby), ALL-CAPS
 *   constants, a lowercase word that is a whole quoted string ("jewellery" is a saved key),
 *   and words next to / | > (regexes and tier keys such as rr->jewellery).
 * - Text we copy verbatim (font licenses, the ruless) and generated or lock files.
 * - Any line with the marker  us-english-ok  (for a quote that must stay as written).
 */
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";

// British -> US. Each entry also covers Capitalized and UPPER forms.
const WORDS = {
  colour: "color", colours: "colors", coloured: "colored", colouring: "coloring", colourful: "colorful",
  colourless: "colorless", recolour: "recolor", recoloured: "recolored", discoloured: "discolored",
  favourite: "favorite", favourites: "favorites", favour: "favor", favoured: "favored",
  centre: "center", centres: "centers", centred: "centered", centring: "centering",
  licence: "license", licences: "licenses", defence: "defense", defences: "defenses", offence: "offense",
  grey: "gray", greys: "grays", greyed: "grayed", greyish: "grayish", greyscale: "grayscale",
  armour: "armor", armours: "armors",
  behaviour: "behavior", behaviours: "behaviors", flavour: "flavor", flavours: "flavors", honour: "honor",
  humour: "humor", neighbour: "neighbor", neighbours: "neighbors", rumour: "rumor", vapour: "vapor",
  endeavour: "endeavor", harbour: "harbor", glamour: "glamor", splendour: "splendor", valour: "valor",
  jewellery: "jewelry", catalogue: "catalog", catalogues: "catalogs", analogue: "analog",
  levelling: "leveling", levelled: "leveled", labelled: "labeled", labelling: "labeling",
  cancelled: "canceled", cancelling: "canceling", modelled: "modeled", modelling: "modeling",
  travelled: "traveled", travelling: "traveling", signalled: "signaled", totalled: "totaled",
  fuelled: "fueled", marvellous: "marvelous", jewelled: "jeweled",
  metre: "meter", metres: "meters", theatre: "theater", fibre: "fiber", lustre: "luster", sombre: "somber",
  calibre: "caliber", spectre: "specter", meagre: "meager", manoeuvre: "maneuver",
  customise: "customize", customised: "customized", customises: "customizes", customising: "customizing",
  customisation: "customization", customisations: "customizations",
  organise: "organize", organised: "organized", organises: "organizes", organising: "organizing", organisation: "organization",
  optimise: "optimize", optimised: "optimized", optimises: "optimizes", optimising: "optimizing", optimisation: "optimization",
  recognise: "recognize", recognised: "recognized", recognises: "recognizes", recognisable: "recognizable",
  realise: "realize", realised: "realized", summarise: "summarize", summarised: "summarized",
  prioritise: "prioritize", prioritised: "prioritized", minimise: "minimize", minimised: "minimized",
  maximise: "maximize", maximised: "maximized", personalise: "personalize", personalised: "personalized",
  visualise: "visualize", normalise: "normalize", normalised: "normalized", finalise: "finalize",
  categorise: "categorize", categorised: "categorized", standardise: "standardize", utilise: "utilize",
  apologise: "apologize", emphasise: "emphasize", specialise: "specialize", specialised: "specialized",
  memorise: "memorize", authorise: "authorize", authorised: "authorized", localise: "localize", localised: "localized",
  synchronise: "synchronize", synchronised: "synchronized", synchronisation: "synchronization",
  initialise: "initialize", initialised: "initialized", criticise: "criticize", stabilise: "stabilize",
  vandalise: "vandalize", vandalised: "vandalized", analyse: "analyze", analysed: "analyzed", analysing: "analyzing",
  paralyse: "paralyze", practise: "practice", cosy: "cozy", cosier: "cozier", whilst: "while",
  anticlockwise: "counterclockwise", sceptical: "skeptical", artefact: "artifact", artefacts: "artifacts",
  fulfil: "fulfill", enrol: "enroll", skilful: "skillful", instalment: "installment", ageing: "aging",
  tickbox: "checkbox", untick: "uncheck", unticked: "unchecked", aluminium: "aluminum", programme: "program",
  cheque: "check", tyre: "tire", plough: "plow", mould: "mold", storey: "story",
};
// Capitalized forms that are game or filter terms (item classes, stats, the colour keyword).
// Quoted ids that are user-visible (tags shown on filter cards) and safe to rename everywhere.
const ID_OK = new Set(["colour-blind"]);
const KEEP_EXACT = new Set(["Armour", "Armours", "Grey"]);

// Folders and files that are verbatim third-party text, history or generated output.
const SKIP = [/^src-tauri\/tests\/fixtures\/client-logs\/sessions\//, /* the game's own log text */ /package-lock\.json$/, /\.tsbuildinfo$/, /^cloud\/public\/fonts\//, /^cloud\/migrations\//,
  /^web\/src\/generated\//, /^scripts\/us-english\.mjs$/, /(^|\/)LICENSE/, /\.(png|jpe?g|webp|gif|ico|woff2?|ttf|otf|wasm|zip|lock)$/i];

const PATTERN = new RegExp(`(?<![A-Za-z0-9_$])(${Object.keys(WORDS).join("|")})(?![A-Za-z0-9_])`, "gi");

function us(word) {
  const lower = word.toLowerCase();
  const to = WORDS[lower];
  if (word === lower) return to;
  if (word === word.toUpperCase()) return null; // constants
  if (word[0] === word[0].toUpperCase() && word.slice(1) === lower.slice(1)) return to[0].toUpperCase() + to.slice(1);
  return null; // odd casing: leave for a person
}

function keep(line, word, at) {
  if (KEEP_EXACT.has(word)) return true;
  const before = line[at - 1] ?? "", after = line[at + word.length] ?? "";
  if (("/|".includes(before) && before) || line.slice(at - 2, at) === "->") return true; // regexes, rr->jewellery keys
  if ("/|".includes(after) && after) return true;
  // A lowercase id or saved key in quotes: "jewellery", "no-armour", "p2f-ssf-jewellery".
  if (word === word.toLowerCase()) {
    const l = line.slice(0, at).match(/["'`]([a-z0-9_-]*)$/), r = line.slice(at + word.length).match(/^([a-z0-9_-]*)["'`]/);
    if (l && r && l[0][0] === r[0].at(-1) && !ID_OK.has(l[1] + word + r[1])) return true;
  }
  return false;
}

export function fixText(text) {
  const found = [];
  const lines = text.split("\n").map((line, i) => {
    if (line.includes("us-english-ok")) return line;
    return line.replace(PATTERN, (word, _w, at) => {
      if (keep(line, word, at)) return word;
      const to = us(word);
      if (!to) return word;
      found.push({ line: i + 1, word, to });
      return to;
    });
  });
  return { text: lines.join("\n"), found };
}

const files = execFileSync("git", ["ls-files"], { encoding: "utf8" }).split("\n").filter((f) => f && !SKIP.some((r) => r.test(f)));
const fix = process.argv.includes("--fix");
let total = 0;
for (const f of files) {
  let src;
  try { src = readFileSync(f, "utf8"); } catch { continue; }
  if (src.includes("\u0000")) continue; // binary
  const { text, found } = fixText(src);
  if (!found.length) continue;
  total += found.length;
  if (fix) writeFileSync(f, text);
  else for (const x of found) console.log(`${f}:${x.line}: "${x.word}" -> "${x.to}"`);
}
if (fix) console.log(`Fixed ${total} British spellings.`);
else if (total) {
  console.log(`\n${total} British spellings. Run: node scripts/us-english.mjs --fix (or add "us-english-ok" to a line that must stay).`);
  process.exit(1);
} else console.log("US English: no British spellings found.");
