/**
 * The site's one loot preview: an optional box of choice rows (strictness, look, stage...) above
 * the LootPreview scene, with the same size, scene, background picker and label sizes everywhere.
 * Used by the home page, filter pages and publish page; the editor can use it too.
 */
import { useState, type ComponentProps, type ReactNode } from "react";
import { SCENARIOS } from "@filter/loot";
import type { Drop } from "@/lib/preview";
import { LootPreview } from "./loot-preview";

/** Game stages the preview can drop loot for, with the area level used for each. */
export const STAGES: [string, string, number][] = [["campaign", "Campaign", 30], ["maps", "Early maps", 68], ["endgame", "Endgame", 82]];
export const stageArea = (stage: string) => STAGES.find((s) => s[0] === stage)?.[2] ?? 82;

/** A row of small toggle buttons (one choice). */
export function PreviewChoice<T extends string | number>({ label, value, options, onChange }: { label: string; value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={label}>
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
  return <PreviewChoice label="Stage" value={value} options={STAGES.map(([k, n]) => [k, n] as [string, string])} onChange={onChange} />;
}

const DROP_KEY = "poe2f.preview.drop";
/** Which loot the preview shows (kept between pages), and a new random drop on demand. */
export function useDrop() {
  const [drop, setDrop] = useState<Drop>(() => {
    let scenario: Drop["scenario"] = "area";
    try { const s = localStorage.getItem(DROP_KEY); if (s === "showcase" || SCENARIOS.some((x) => x.id === s)) scenario = s as Drop["scenario"]; } catch { /* private mode */ }
    return { scenario, seed: 1 + Math.floor(Math.random() * 1e6) };
  });
  const set = (scenario: Drop["scenario"]) => {
    try { localStorage.setItem(DROP_KEY, scenario); } catch { /* private mode */ }
    setDrop((d) => ({ scenario, seed: scenario === d.scenario ? d.seed : 1 + Math.floor(Math.random() * 1e6) }));
  };
  return { drop, setScenario: set, reroll: () => setDrop((d) => ({ ...d, seed: 1 + Math.floor(Math.random() * 1e6), scenario: d.scenario === "showcase" ? "area" : d.scenario })) };
}
export type DropControl = ReturnType<typeof useDrop>;

/** The loot row: every tier once, or a random drop from a typical area, a boss or a juiced map, and a reroll. */
export function DropChoice({ control }: { control: DropControl }) {
  const { drop, setScenario, reroll } = control;
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <PreviewChoice label="Loot" value={drop.scenario} onChange={setScenario}
        options={[["showcase", "Every tier"] as [Drop["scenario"], string], ...SCENARIOS.map((s) => [s.id, s.name] as [Drop["scenario"], string])]} />
      <button type="button" onClick={reroll} title="Roll a new random drop"
        className="p2-reroll inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-sm transition outline-focus-ring focus-visible:outline-2">
        <svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" aria-hidden><rect x="3" y="3" width="14" height="14" rx="3" /><circle cx="7" cy="7" r="1" fill="currentColor" /><circle cx="13" cy="13" r="1" fill="currentColor" /><circle cx="13" cy="7" r="1" fill="currentColor" /><circle cx="7" cy="13" r="1" fill="currentColor" /><circle cx="10" cy="10" r="1" fill="currentColor" /></svg>
        New drop
      </button>
    </div>
  );
}

/** Choice rows (in a box) above the preview scene; with drop, the loot row and New drop button too. */
export function FilterPreview({ controls, drop, ...preview }: { controls?: ReactNode; drop?: DropControl } & ComponentProps<typeof LootPreview>) {
  if (drop) controls = <>{controls}<DropChoice control={drop} /></>;
  return (
    <div className="flex flex-col gap-4">
      {controls && <div className="flex flex-col gap-2 rounded-lg border border-secondary bg-secondary p-3">{controls}</div>}
      <LootPreview {...preview} />
    </div>
  );
}
