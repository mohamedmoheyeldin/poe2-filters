/** StrictnessSelector, ClassAscendancyPicker, GameStagePicker, UpdatePrompt. */
import { ArrowUpRight } from "@untitledui/icons";
import { CLASSES, CLASSES_SOON, SOON_TEXT, STRICTNESS, STRICTNESS_NAMES, type Strictness } from "@shared/lists";
import { CLASS_GLYPH } from "@shared/class-emblems";
import { Button } from "@/components/base/buttons/button";
import { cx } from "@/utils/cx";

const tile = (on: boolean) =>
  cx(
    "flex flex-col items-start gap-1 rounded-lg border p-3 text-left outline-focus-ring transition focus-visible:outline-2",
    on ? "border-brand bg-tertiary ring-1 ring-brand" : "border-secondary bg-secondary hover:border-primary",
  );

const STRICT_NOTES: Record<Strictness, string> = {
  soft: "Shows almost everything",
  regular: "Hides the clutter",
  "semi-strict": "Early maps",
  strict: "Mid endgame",
  "very-strict": "Late endgame",
  "uber-strict": "Only valuable drops",
  "uber-plus-strict": "Just the very best",
};

export function StrictnessSelector({ value, onChange }: { value: Strictness; onChange: (s: Strictness) => void }) {
  return (
    <div role="radiogroup" aria-label="Strictness" className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
      {STRICTNESS.map((s, i) => (
        <button key={s} type="button" role="radio" aria-checked={s === value} aria-label={`${STRICTNESS_NAMES[s]}: ${STRICT_NOTES[s]}`} className={tile(s === value)} onClick={() => onChange(s)}>
          <span className="text-xs text-tertiary">Level {i}</span>
          <span className="text-sm font-semibold text-primary">{STRICTNESS_NAMES[s]}</span>
          <span className="text-xs text-tertiary">{STRICT_NOTES[s]}</span>
        </button>
      ))}
    </div>
  );
}

export function ClassAscendancyPicker({ cls, ascendancy, onChange }: { cls: string; ascendancy: string | null; onChange: (cls: string, asc: string | null) => void }) {
  return (
    <div className="flex flex-col gap-3">
      <div role="radiogroup" aria-label="Class" className="flex flex-wrap gap-x-4 gap-y-3">
        {["Any", ...Object.keys(CLASSES)].map((c) => (
          <div key={c} className="flex flex-col items-center gap-1.5">
            <ClassMedal cls={c} on={c === cls} onClick={() => onChange(c, null)} />
            <span className={cx("medal-name", c === cls && "on")}>{c === "Any" ? "All" : c}</span>
          </div>
        ))}
        {CLASSES_SOON.map((c) => (
          <div key={c} className="flex flex-col items-center gap-1.5">
            <ClassMedal cls={c} on={false} soon onClick={() => {}} />
            <span className="medal-name">{c}</span>
            <span className="p2-soon">{SOON_TEXT}</span>
          </div>
        ))}
      </div>
      {cls !== "Any" && CLASSES[cls] && (
        <div role="radiogroup" aria-label="Ascendancy" className="flex flex-wrap gap-2">
          {[null, ...CLASSES[cls]].map((a) => (
            <button key={a ?? "none"} type="button" role="radio" aria-checked={a === ascendancy} className={cx(tile(a === ascendancy), "px-3 py-2")} onClick={() => onChange(cls, a)}>
              <span className="text-sm text-primary">{a ?? "Any ascendancy"}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export const GAME_STAGES: { id: string; name: string; level: string; strictness: Strictness; note: string }[] = [
  { id: "campaign", name: "Campaign", level: "Level 1+", strictness: "regular", note: "Leveling a new character" },
  { id: "interludes", name: "Interludes", level: "Level 55+", strictness: "semi-strict", note: "Late campaign" },
  { id: "maps", name: "Progressing maps", level: "Level 70+", strictness: "strict", note: "First maps" },
  { id: "early", name: "Early endgame", level: "Level 80+", strictness: "very-strict", note: "Atlas progress" },
  { id: "late", name: "Late endgame", level: "Level 90+", strictness: "uber-strict", note: "Juiced maps, bosses" },
  { id: "verylate", name: "Very late endgame", level: "Level 95+", strictness: "uber-plus-strict", note: "Farming at the top" },
];

export function GameStagePicker({ value, onChange }: { value: string; onChange: (id: string, strictness: Strictness) => void }) {
  return (
    <div role="radiogroup" aria-label="Where are you in the game?" className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
      {GAME_STAGES.map((s) => (
        <button key={s.id} type="button" role="radio" aria-checked={s.id === value} aria-label={`${s.name}, ${s.level}: ${s.note}`} className={cx(tile(s.id === value), "min-h-24")} onClick={() => onChange(s.id, s.strictness)}>
          <span className="font-display text-md text-primary">{s.name}</span>
          <span className="text-xs text-tertiary">{s.level}</span>
          <span className="mt-auto text-xs text-secondary">{s.note}</span>
        </button>
      ))}
    </div>
  );
}

/** Desktop app: a new version is available. */
export function UpdatePrompt({ version, notes, onUpdate, onLater, isUpdating }: { version: string; notes: string[]; onUpdate: () => void; onLater: () => void; isUpdating?: boolean }) {
  return (
    <div role="dialog" aria-label={`Version ${version} is available`} className="flex w-full max-w-md flex-col gap-3 rounded-xl border border-brand bg-secondary p-5 shadow-lg">
      <div className="flex items-center gap-2">
        <ArrowUpRight className="size-5 text-fg-brand-primary" aria-hidden />
        <h3 className="text-md font-semibold text-primary">PoE2 Filters {version} is available</h3>
      </div>
      {notes.length ? (
        <ul className="list-disc pl-5 text-sm text-secondary">{notes.slice(0, 5).map((n, i) => <li key={i}>{n}</li>)}</ul>
      ) : (
        <p className="text-sm text-secondary">Bug fixes and improvements.</p>
      )}
      <p className="text-xs text-tertiary">Your filters and settings are kept.</p>
      <div className="flex justify-end gap-2">
        <Button color="secondary" onClick={onLater} isDisabled={isUpdating}>Later</Button>
        <Button onClick={onUpdate} isLoading={isUpdating}>Update now</Button>
      </div>
    </div>
  );
}

/** A round class medallion (same look as the editor's class picker). */
export function ClassMedal({ cls, on, onClick, size = "lg", soon }: { cls: string; on: boolean; onClick: () => void; size?: "lg" | "sm"; soon?: boolean }) {
  const px = size === "lg" ? 46 : 30;
  return (
    <button type="button" role="radio" aria-checked={on} aria-label={cls === "Any" ? "Any class" : soon ? `${cls}: ${SOON_TEXT}` : cls} title={soon ? `${cls}: ${SOON_TEXT}` : cls} onClick={onClick} disabled={soon}
      className={cx("medal outline-focus-ring focus-visible:outline-2", size === "lg" ? "medal-lg" : "medal-sm", on && "on", soon && "is-soon")}>
      <svg viewBox="0 0 100 100" width={px} height={px} className="medal-glyph" aria-hidden>
        <path d={CLASS_GLYPH[cls] ?? CLASS_GLYPH.Any} fill="none" strokeLinejoin="round" strokeLinecap="round" />
      </svg>
    </button>
  );
}
