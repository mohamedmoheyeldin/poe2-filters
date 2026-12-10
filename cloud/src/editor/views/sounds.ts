/**
 * Sounds: every drop sound in one place. All on or off (recipe.global.noSounds), how loud
 * (look.sounds), a sound pack (look.pack) and the player's own alert per rank or kind of drop
 * (look.alerts), each with a preview. One rule's own sound stays in Cosmetic and Custom rules
 * (recipe.styles / rules), which win over all of this.
 */
import { playSound } from "../../filter/sound";
import { libraryById, libraryFile, SLOT_NAMES, SOUND_LIBRARY, SOUND_SLOTS, type SoundSlot } from "../../filter/sound-library";
import type { Sound } from "../../filter/style";
import { ALERT_SOUNDS, defaultLibrary, isOriginalLook, libraryOf, soundFor, soundPackById, SOUND_PACKS, templateById, type Group, type LookOptions, type Rank } from "../../filter/template";
import { clear, h } from "../dom";
import { icon } from "../icons";
import { change, S } from "../state";
import { sectionTitle } from "../ui";
import { setLook } from "./themes";

type AlertKey = keyof NonNullable<LookOptions["alerts"]>;

const RANK_ROWS: [Rank & AlertKey, string, string][] = [
  ["S", "Rank S", "The very best drops: mirror-tier currency, top uniques."],
  ["A", "Rank A", "Great drops you always want to hear."],
  ["B", "Rank B", "Good drops. Many packs keep these quiet."],
];
const GROUP_ROWS: [Group & AlertKey, string][] = [
  ["currency", "Currency"], ["gold", "Gold"], ["unique", "Uniques"], ["map", "Waystones and maps"], ["fragment", "Fragments and keys"],
  ["gem", "Gems"], ["socket", "Runes and soul cores"], ["jewel", "Jewels"], ["craft", "Crafting bases"], ["gear", "Rare gear"],
  ["flask", "Flasks and charms"], ["quest", "Quest items"], ["unknown", "New and unknown items"], ["misc", "Everything else"],
];

/** Play a short run of alerts, one after another. */
function playRun(list: (Sound | null)[], gap = 650): void {
  list.filter(Boolean).forEach((s, i) => setTimeout(() => playSound(s), i * gap));
}
/** One of our library sounds, as a sound to play. */
const libSound = (pack: string, slot: SoundSlot, vol = 260): Sound => ({ id: "file", vol, file: libraryFile(pack, slot) });

function playBtn(label: string, run: () => void, disabled = false): HTMLElement {
  return h("button", { type: "button", class: "icon-btn snd-play", title: label, "aria-label": label, disabled, onclick: (e: MouseEvent) => { e.stopPropagation(); run(); } }, icon("play", 16));
}

function setAlert(key: AlertKey, value: string): void {
  const alerts = { ...(S.doc.recipe.look?.alerts ?? {}) };
  if (value) alerts[key] = value;
  else delete alerts[key];
  setLook({ alerts });
}

/** A sound picker: the pack's choice (empty), a game alert, any sound of our library, or none. */
function alertSelect(key: AlertKey, label: string, current: string | undefined): HTMLElement {
  return h("select", { "aria-label": `Sound for ${label}`, onchange: (e: Event) => setAlert(key, (e.target as HTMLSelectElement).value) },
    h("option", { value: "", text: "From the pack", selected: !current }),
    h("option", { value: "none", text: "No sound", selected: current === "none" }),
    h("optgroup", { attrs: { label: "The game's alerts" } }, ...ALERT_SOUNDS.map((a) => h("option", { value: a.id, text: a.name, selected: current === a.id }))),
    ...SOUND_LIBRARY.map((p) => h("optgroup", { attrs: { label: `${p.name} (poe2filters.com sounds)` } },
      ...SOUND_SLOTS.map((sl) => { const v = `lib:${p.id}:${sl}`; return h("option", { value: v, text: `${p.name}: ${SLOT_NAMES[sl]}`, selected: current === v }); }))));
}

export function renderSounds(root: HTMLElement): void {
  const look = S.doc.recipe.look ?? {};
  const off = !!S.doc.recipe.global?.noSounds;
  const ours = isOriginalLook(look);
  const alerts = look.alerts ?? {};
  const level = look.sounds ?? "normal";
  const pack = soundPackById(look.pack);
  const tpl = templateById(look.id)!;
  const lib = ours ? libraryOf(tpl, look) : null;
  const fromSpot = look.positional !== false;

  const setOff = (v: boolean) => change((r) => {
    const g = { ...(r.global ?? {}) };
    if (v) g.noSounds = true;
    else delete g.noSounds;
    if (Object.keys(g).length) r.global = g;
    else delete r.global;
  });

  const packCard = (id: string, name: string, text: string, sample: () => void) =>
    h("div", { class: `snd-pack${(look.pack ?? "") === id ? " on" : ""}`, role: "radio", "aria-checked": String((look.pack ?? "") === id), tabindex: "0",
      onclick: () => setLook({ pack: id || undefined }), onkeydown: (e: KeyboardEvent) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setLook({ pack: id || undefined }); } } },
      h("div", { class: "snd-pack-top" }, h("b", { text: name }), playBtn(`Hear ${name}`, sample)),
      h("span", { text }));

  const previewOf = (opts: LookOptions) => () => playRun([soundFor(opts, "currency", "S"), soundFor(opts, "currency", "A"), soundFor(opts, "currency", "B")]);

  const libCard = (id: string, name: string, text: string, mood: string, on: boolean, value: string | undefined) =>
    h("div", { class: `snd-pack snd-lib${on ? " on" : ""}`, role: "radio", "aria-checked": String(on), tabindex: "0",
      onclick: () => setLook({ library: value }), onkeydown: (e: KeyboardEvent) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setLook({ library: value }); } } },
      h("div", { class: "snd-pack-top" }, h("b", { text: name }),
        id ? playBtn(`Hear ${name}`, () => playRun([libSound(id, "jackpot"), libSound(id, "currency"), libSound(id, "unique"), libSound(id, "good")], 1500)) : null),
      mood ? h("small", { class: "snd-mood", text: mood }) : null,
      h("span", { text }),
      id ? h("a", { class: "snd-get", href: `/sounds/p2f-${id}-sounds.zip`, attrs: { download: "" }, text: "Download the files", onclick: (e: MouseEvent) => e.stopPropagation() }) : null);
  const libNow = lib ? libraryById(lib) : undefined;

  const body = ours
    ? [
        sectionTitle("Game sounds", "The default. Which of the game's 16 built-in sounds each kind of drop plays, and how loud. Nothing to download, and it works everywhere: PC, PlayStation and Xbox. Works with any look."),
        h("div", { class: "snd-packs", role: "radiogroup", "aria-label": "Game sounds" },
          packCard("", "The look's own sounds", "Each look comes with its own set of the game's sounds.", previewOf({ ...look, pack: undefined })),
          ...SOUND_PACKS.map((p) => packCard(p.id, p.name, p.text, previewOf({ ...look, pack: p.id })))),
        sectionTitle("Extra sound packs (need .mp3 files, PC only)", "Optional. Original sounds made by poe2filters.com, played on top of the game sounds above. Click ▶ to hear the real files."),
        h("div", { class: "panel snd-how" },
          h("p", {}, h("b", { text: "How they reach the game: " }), "the game plays a sound file only when it sits next to your filter on your PC. The desktop app puts the files there for you; from the website, download the set and unzip it into the same folder as the filter (Documents/My Games/Path of Exile 2)."),
          h("p", { class: "muted" }, h("b", { text: "Not on PlayStation or Xbox: " }), "a console loads its filter from your pathofexile.com account, which holds the filter's text only, and a console has no folder to put sound files in. The console export always uses the game sounds above, so nothing goes silent.")),
        h("div", { class: "snd-packs", role: "radiogroup", "aria-label": "Extra sound pack" },
          libCard("", "None", "Game sounds only. This is the default.", "", lib === null, undefined),
          ...[...SOUND_LIBRARY].sort((x, y) => Number(y.id === defaultLibrary(tpl)) - Number(x.id === defaultLibrary(tpl))).map((p) => libCard(p.id, p.name, p.text, p.id === defaultLibrary(tpl) ? `${p.mood} · suits this look` : p.mood, lib === p.id, p.id))),
        sectionTitle("Your own picks", "Change the sound for one rank or one kind of drop. A kind of drop wins over its rank."),
        h("div", { class: "snd-grid" },
          h("h3", { text: "By rank" }),
          ...RANK_ROWS.map(([k, label, hint]) => h("div", { class: "snd-row" },
            h("span", { class: "snd-name" }, h("b", { text: label }), h("small", { text: hint })),
            alertSelect(k, label, alerts[k]),
            playBtn(`Hear ${label}`, () => playRun([soundFor(look, "misc", k)]), alerts[k] === "none"))),
          h("h3", { text: "By kind of drop" }),
          ...GROUP_ROWS.map(([k, label]) => h("div", { class: "snd-row" },
            h("span", { class: "snd-name" }, h("b", { text: label })),
            alertSelect(k, label, alerts[k]),
            playBtn(`Hear ${label}`, () => playRun([soundFor(look, k, "A") ?? soundFor(look, k, "S")]), alerts[k] === "none")))),
        Object.keys(alerts).length ? h("button", { text: "Back to the pack's sounds", onclick: () => setLook({ alerts: {} }) }) : null,
      ]
    : [h("div", { class: "panel" },
        h("p", { text: "Sound packs and your own picks work with poe2filters.com looks." }),
        h("p", {}, h("a", { href: "#themes", text: "Choose a look in Themes" }), ". You can still turn every sound off above, or change single tiers in ", h("a", { href: "#cosmetic", text: "Cosmetic" }), "."))];

  clear(root, h("div", { class: "sounds" },
    sectionTitle("Sounds", "What you hear when something good drops. Click ▶ to listen. The site's own sounds play as they are in game; the game's 16 alerts play as preview chimes, because they belong to the game."),
    h("div", { class: "panel snd-top" },
      h("div", { class: "snd-switch", role: "radiogroup", "aria-label": "Drop sounds" },
        h("span", { class: "snd-label", text: "Drop sounds" }),
        h("button", { class: off ? "" : "on", "aria-pressed": String(!off), onclick: () => setOff(false) }, icon("sounds", 16), h("span", { text: "On" })),
        h("button", { class: off ? "on" : "", "aria-pressed": String(off), onclick: () => setOff(true) }, h("span", { text: "Off" }))),
      ours && !off
        ? h("div", { class: "snd-switch", role: "radiogroup", "aria-label": "How many sounds" },
            h("span", { class: "snd-label", text: "How many" }),
            ...([["quiet", "Quiet", "Only rank S makes a sound"], ["normal", "Normal", "Ranks S and A, some B"], ["loud", "Loud", "S, A and B at full volume"]] as const).map(([v, label, hint]) =>
              h("button", { class: level === v ? "on" : "", title: hint, "aria-pressed": String(level === v), onclick: () => setLook({ sounds: v }) }, h("span", { text: label }))))
        : null,
      ours && !off
        ? h("div", { class: "snd-switch", role: "radiogroup", "aria-label": "Where alerts play from" },
            h("span", { class: "snd-label", text: "Heard from" }),
            h("button", { class: fromSpot ? "on" : "", title: "You hear which side of the screen the drop is on", "aria-pressed": String(fromSpot), onclick: () => setLook({ positional: undefined }) }, h("span", { text: "Where it dropped" })),
            h("button", { class: fromSpot ? "" : "on", title: "Every alert at the same spot and volume", "aria-pressed": String(!fromSpot), onclick: () => setLook({ positional: false }) }, h("span", { text: "Your character" })))
        : null,
      h("p", { class: "muted small", text: off ? "Every drop is silent. Light beams and map icons stay." : [pack ? `Game sounds: ${pack.name}.` : ours ? "Game sounds: the look's own." : "", libNow ? `Extra sound pack: ${libNow.name} (.mp3 files, PC only).` : ours ? "No extra sound pack, so nothing to download and it sounds the same on console." : "", ours ? "The game's own drop clink is off whenever an alert plays." : ""].filter(Boolean).join(" ") })),
    ...(off ? [] : body),
    h("p", { class: "muted snd-foot" }, "One rule's own sound and volume: ", h("a", { href: "#cosmetic", text: "Cosmetic" }), " (by tier) or ", h("a", { href: "#custom", text: "Custom Rules" }), ". Those win over everything here.")));
}
