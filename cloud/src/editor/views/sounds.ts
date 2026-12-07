/**
 * Sounds: every drop sound in one place. All on or off (recipe.global.noSounds), how loud
 * (look.sounds), a sound pack (look.pack) and the player's own alert per rank or kind of drop
 * (look.alerts), each with a preview. One rule's own sound stays in Cosmetic and Custom rules
 * (recipe.styles / rules), which win over all of this.
 */
import { playAlert } from "../../filter/sound";
import { ALERT_SOUNDS, isOriginalLook, soundFor, soundPackById, SOUND_PACKS, type Group, type LookOptions, type Rank } from "../../filter/template";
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
function playRun(list: ({ id: string; vol: number } | null)[]): void {
  list.filter(Boolean).forEach((s, i) => setTimeout(() => playAlert(s!.id, s!.vol), i * 650));
}

function playBtn(label: string, run: () => void, disabled = false): HTMLElement {
  return h("button", { type: "button", class: "icon-btn snd-play", title: label, "aria-label": label, disabled, onclick: (e: MouseEvent) => { e.stopPropagation(); run(); } }, icon("play", 16));
}

function setAlert(key: AlertKey, value: string): void {
  const alerts = { ...(S.doc.recipe.look?.alerts ?? {}) };
  if (value) alerts[key] = value;
  else delete alerts[key];
  setLook({ alerts });
}

/** A sound picker: the pack's choice (empty), a game alert, or none. */
function alertSelect(key: AlertKey, label: string, current: string | undefined): HTMLElement {
  return h("select", { "aria-label": `Sound for ${label}`, onchange: (e: Event) => setAlert(key, (e.target as HTMLSelectElement).value) },
    h("option", { value: "", text: "From the pack", selected: !current }),
    h("option", { value: "none", text: "No sound", selected: current === "none" }),
    ...ALERT_SOUNDS.map((a) => h("option", { value: a.id, text: a.name, selected: current === a.id })));
}

export function renderSounds(root: HTMLElement): void {
  const look = S.doc.recipe.look ?? {};
  const off = !!S.doc.recipe.global?.noSounds;
  const ours = isOriginalLook(look);
  const alerts = look.alerts ?? {};
  const level = look.sounds ?? "normal";
  const pack = soundPackById(look.pack);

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

  const body = ours
    ? [
        sectionTitle("Sound pack", "Which of the game's alerts each kind of drop plays. Works with any look."),
        h("div", { class: "snd-packs", role: "radiogroup", "aria-label": "Sound pack" },
          packCard("", "The look's own sounds", "Each look comes with its own set of alerts.", previewOf({ ...look, pack: undefined })),
          ...SOUND_PACKS.map((p) => packCard(p.id, p.name, p.text, previewOf({ ...look, pack: p.id })))),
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
        h("p", { text: "This filter uses NeverSink's original look, with his own sounds. Sound packs and your own picks work with poe2filters.com looks." }),
        h("p", {}, h("a", { href: "#themes", text: "Choose a look in Themes" }), ". You can still turn every sound off above, or change single tiers in ", h("a", { href: "#cosmetic", text: "Cosmetic" }), "."))];

  clear(root, h("div", { class: "sounds" },
    sectionTitle("Sounds", "What you hear when something good drops. Click ▶ to listen. These are preview chimes: in game, each number plays the game's own alert."),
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
      h("p", { class: "muted small", text: off ? "Every drop is silent. Light beams and map icons stay." : pack ? `Pack: ${pack.name}.` : "Using the look's own sounds." })),
    ...(off ? [] : body),
    h("p", { class: "muted snd-foot" }, "One rule's own sound and volume: ", h("a", { href: "#cosmetic", text: "Cosmetic" }), " (by tier) or ", h("a", { href: "#custom", text: "Custom Rules" }), ". Those win over everything here.")));
}
