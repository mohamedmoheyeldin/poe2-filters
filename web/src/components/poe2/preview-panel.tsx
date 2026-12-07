/**
 * The site's one loot preview: an optional box of choice rows (strictness, look, stage...) above
 * the LootPreview scene, with the same size, scene, background picker and label sizes everywhere.
 * Used by the home page, filter pages and publish page; the editor can use it too.
 */
import type { ComponentProps, ReactNode } from "react";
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

/** Choice rows (in a box) above the preview scene. */
export function FilterPreview({ controls, ...preview }: { controls?: ReactNode } & ComponentProps<typeof LootPreview>) {
  return (
    <div className="flex flex-col gap-4">
      {controls && <div className="flex flex-col gap-2 rounded-lg border border-secondary bg-secondary p-3">{controls}</div>}
      <LootPreview {...preview} />
    </div>
  );
}
