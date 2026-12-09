/**
 * The site's one loot preview: an optional box of choice rows (strictness, look, stage...) above
 * the LootPreview scene, with the same size, scene, background picker and label sizes everywhere.
 * Used by the home page, filter pages and publish page; the editor can use it too.
 */
import { t } from "@/i18n";
import { UI } from "@/i18n/ui";
import { useEffect, useRef, useState, type ComponentProps, type ReactNode } from "react";
import { RANDOM, SCENARIOS } from "@filter/loot";
import type { Drop } from "@/lib/preview";
import { LootPreview } from "./loot-preview";

/** Game stages the preview can drop loot for, with the area level used for each. */
export const STAGES: [string, string, number][] = [["campaign", t(UI.preview.campaign), 30], ["maps", t(UI.preview.earlyMaps), 68], ["endgame", t(UI.preview.endgame), 82]];
export const stageArea = (stage: string) => STAGES.find((s) => s[0] === stage)?.[2] ?? 82;

/** A row of small toggle buttons (one choice). */
export function PreviewChoice<T extends string | number>({ label, value, options, onChange }: { label: string; value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div className="flex flex-wrap items-center justify-center gap-1.5" role="group" aria-label={label}>
      <span className="mr-1 text-sm text-tertiary" aria-hidden>{label}</span>
      {options.map(([v, name]) => (
        <button key={String(v)} type="button" aria-pressed={v === value} onClick={() => onChange(v)}
          className={`rounded-md border px-2.5 py-1 text-sm transition outline-focus-ring focus-visible:outline-2 ${v === value ? "border-brand bg-brand-primary/15 text-primary" : "border-secondary text-tertiary hover:border-primary hover:text-secondary"}`}>
          {name}
        </button>
      ))}
    </div>
  );
}

/** The stage row: campaign, early maps or endgame drops. */
export function StageChoice({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return <PreviewChoice label={t(UI.preview.stage)} value={value} options={STAGES.map(([k, n]) => [k, n] as [string, string])} onChange={onChange} />;
}

const DROP_KEY = "poe2f.preview.drop";
/** Which loot the preview shows (kept between pages), and a new random drop on demand. */
export function useDrop() {
  const newSeed = () => 1 + Math.floor(Math.random() * 1e6);
  const [drop, setDrop] = useState<Drop>(() => {
    let scenario: Drop["scenario"] = "area";
    try { const s = localStorage.getItem(DROP_KEY); if (s === "showcase" || s === RANDOM.id || SCENARIOS.some((x) => x.id === s)) scenario = s as Drop["scenario"]; } catch { /* private mode */ }
    return { scenario, seed: newSeed() };
  });
  const remember = (s: Drop["scenario"]) => { try { localStorage.setItem(DROP_KEY, s); } catch { /* private mode */ } };
  const set = (scenario: Drop["scenario"]) => { remember(scenario); setDrop((d) => ({ scenario, seed: scenario === d.scenario ? d.seed : newSeed() })); };
  return {
    drop,
    setScenario: set,
    /** Another drop of the same kind ("Every tier" has only one, so it rolls a typical area). */
    reroll: () => setDrop((d) => { const scenario = d.scenario === "showcase" ? "area" : d.scenario; remember(scenario); return { scenario, seed: newSeed() }; }),
    /** The random loot generator: a fresh, fully random pile every press. */
    random: () => { remember(RANDOM.id); setDrop({ scenario: RANDOM.id, seed: newSeed() }); },
  };
}
export type DropControl = ReturnType<typeof useDrop>;

const DICE = <svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" aria-hidden><rect x="3" y="3" width="14" height="14" rx="3" /><circle cx="7" cy="7" r="1" fill="currentColor" /><circle cx="13" cy="13" r="1" fill="currentColor" /><circle cx="13" cy="7" r="1" fill="currentColor" /><circle cx="7" cy="13" r="1" fill="currentColor" /><circle cx="10" cy="10" r="1" fill="currentColor" /></svg>;

/**
 * The loot row: preset drops (every tier once, a typical area, a boss, a juiced map; press the
 * chosen one again for another pile) and the Random loot button: a fully random pile on every press.
 * Eldin (2026-12-09): New drop did the same as Random loot, so it's gone; the button is just "Random loot".
 */
export function DropChoice({ control }: { control: DropControl }) {
  const { drop, setScenario, reroll, random } = control;
  const isRandom = drop.scenario === RANDOM.id;
  return (
    <div className="flex flex-wrap items-center justify-center gap-1.5">
      <span className="mr-1 text-sm text-tertiary select-none" aria-hidden>{t(UI.preview.loot)}</span>
      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={t(UI.preview.presets)}>
        {[["showcase", t(UI.preview.everyTier), t(UI.preview.everyTierText)] as const, ...SCENARIOS.map((s) => [s.id, s.name, s.text] as const)].map(([v, name, text]) => (
          <button key={v} type="button" aria-pressed={v === drop.scenario} title={v === drop.scenario && v !== "showcase" ? `${text} · ${t(UI.preview.rollPreset)}` : text} onClick={() => (v === drop.scenario && v !== "showcase" ? reroll() : setScenario(v))}
            className={`rounded-md border px-2.5 py-1 text-sm transition outline-focus-ring focus-visible:outline-2 ${v === drop.scenario ? "border-brand bg-brand-primary/15 text-primary" : "border-secondary text-tertiary hover:border-primary hover:text-secondary"}`}>
            {name}
          </button>
        ))}
      </div>
      <span className="mx-1 h-6 w-px bg-[var(--p2-panel-border)]" aria-hidden />
      <button type="button" onClick={random} aria-pressed={isRandom} title={RANDOM.text}
        className={`p2-random inline-flex items-center gap-2 rounded-md border px-3.5 py-1.5 text-sm font-semibold transition outline-focus-ring focus-visible:outline-2 ${isRandom ? "p2-random-on" : ""}`}>
        {DICE}{t(UI.preview.random)}
      </button>
    </div>
  );
}

/** Choice rows (in a box) above the preview scene; with drop, the loot row and New drop button too. */
export function FilterPreview({ controls, drop, ...preview }: { controls?: ReactNode; drop?: DropControl } & ComponentProps<typeof LootPreview>) {
  // New drop / Random loot: hear the alerts of the pile that was just rolled. Not on first load
  // (browsers only allow sound after a press), and a touch later so the new items are in.
  const seed = drop?.drop.seed;
  const lastSeed = useRef(seed);
  const items = useRef(preview.items);
  items.current = preview.items;
  useEffect(() => {
    if (seed === lastSeed.current) return;
    lastSeed.current = seed;
    const t = setTimeout(() => void import("@filter/sound").then((m) => m.playDrop((items.current ?? []).map((i) => i.look))), 150);
    return () => clearTimeout(t);
  }, [seed]);
  if (drop) controls = <>{controls}<DropChoice control={drop} /></>;
  return (
    <div className="flex flex-col gap-4">
      {controls && <div className="p2-plate flex flex-col items-center gap-3 rounded-xl border p-4">{controls}</div>}
      <LootPreview {...preview} />
    </div>
  );
}
