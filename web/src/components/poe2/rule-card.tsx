/**
 * RuleCard (RuleBuilder): a custom rule: conditions checked line by line with the shared
 * validator, Show/Hide, its look, Continue, move up/down, with a live label preview.
 */
import { ArrowDown, ArrowUp, Plus, Trash01 } from "@untitledui/icons";
import type { CustomRule } from "@filter/recipe";
import { checkLine, CONDITIONS } from "@filter/validate";
import { Button } from "@/components/base/buttons/button";
import { ButtonUtility } from "@/components/base/buttons/button-utility";
import { Checkbox } from "@/components/base/checkbox/checkbox";
import { NativeSelect } from "@/components/base/select/select-native";
import { Toggle } from "@/components/base/toggle/toggle";
import { ColorPicker } from "./color-picker";
import { LootPreview } from "./loot-preview";
import { SoundPicker } from "./sound-picker";

const HINTS: Record<string, string> = {
  BaseType: '== "Divine Orb"', Class: '== "Rings"', Rarity: ">= Rare", AreaLevel: ">= 65", ItemLevel: ">= 82", StackSize: ">= 10", Quality: ">= 15",
};

export interface RuleCardProps {
  rule: CustomRule;
  onChange: (r: CustomRule) => void;
  onDelete: () => void;
  onMove?: (dir: -1 | 1) => void;
  isFirst?: boolean;
  isLast?: boolean;
}

export function RuleCard({ rule, onChange, onDelete, onMove, isFirst, isLast }: RuleCardProps) {
  const set = (p: Partial<CustomRule>) => onChange({ ...rule, ...p });
  const sample = /"([^"]+)"/.exec(rule.conds.find((c) => c.startsWith("BaseType")) ?? "")?.[1] ?? "Your item";
  return (
    <section className="flex flex-col gap-4 rounded-lg border border-secondary bg-secondary p-4" aria-label={`Rule ${rule.name}`}>
      <div className="flex flex-wrap items-center gap-3">
        <Toggle size="sm" label="On" isSelected={rule.on} onChange={(v) => set({ on: v })} />
        <label className="sr-only" htmlFor={`rn-${rule.id}`}>Rule name</label>
        <input
          id={`rn-${rule.id}`}
          value={rule.name}
          maxLength={60}
          onChange={(e) => set({ name: e.target.value })}
          className="min-w-40 flex-1 rounded-lg border border-primary bg-primary px-3 py-2 text-sm text-primary outline-focus-ring focus-visible:outline-2"
        />
        <NativeSelect aria-label="Action" size="sm" value={rule.action} onChange={(e) => set({ action: e.target.value as "Show" | "Hide" })} options={[{ label: "Show", value: "Show" }, { label: "Hide", value: "Hide" }]} />
        {onMove && <ButtonUtility icon={ArrowUp} tooltip="Move up (earlier rules win)" isDisabled={isFirst} onClick={() => onMove(-1)} />}
        {onMove && <ButtonUtility icon={ArrowDown} tooltip="Move down" isDisabled={isLast} onClick={() => onMove(1)} />}
        <ButtonUtility icon={Trash01} tooltip="Delete rule" onClick={onDelete} />
      </div>

      <div className="flex flex-col gap-2">
        <p className="text-sm font-medium text-secondary">When an item matches all of these</p>
        {rule.conds.map((line, i) => {
          const kw = line.split(/\s/)[0];
          const rest = line.slice(kw.length).trim();
          const problem = checkLine(line);
          const update = (k: string, r: string) => set({ conds: rule.conds.map((c, j) => (j === i ? `${k} ${r}`.trim() : c)) });
          return (
            <div key={i} className="flex flex-col gap-1">
              <div className="flex flex-wrap items-center gap-2">
                <NativeSelect aria-label="Condition" size="sm" value={kw} onChange={(e) => update(e.target.value, HINTS[e.target.value] ?? "")} options={CONDITIONS.map((c) => ({ label: c, value: c }))} />
                <input
                  aria-label={`${kw} value`}
                  value={rest}
                  placeholder={HINTS[kw] ?? ""}
                  spellCheck={false}
                  onChange={(e) => update(kw, e.target.value)}
                  className="min-w-48 flex-1 rounded-lg border border-primary bg-primary px-3 py-2 font-mono text-sm text-primary outline-focus-ring focus-visible:outline-2"
                />
                <ButtonUtility icon={Trash01} size="xs" tooltip="Remove condition" onClick={() => set({ conds: rule.conds.filter((_, j) => j !== i) })} />
              </div>
              {problem && <p className={problem.level === "error" ? "text-sm text-error-primary" : "text-sm text-warning-primary"} role="alert">{problem.message}</p>}
            </div>
          );
        })}
        {rule.conds.length === 0 && <p className="text-sm text-warning-primary">No conditions: this rule matches every item.</p>}
        <div>
          <Button size="sm" color="secondary" iconLeading={Plus} onClick={() => set({ conds: [...rule.conds, 'BaseType == ""'] })}>Add condition</Button>
        </div>
      </div>

      {rule.action === "Show" ? (
        <div className="flex flex-col gap-4">
          <p className="text-sm font-medium text-secondary">Then show it like this</p>
          <LootPreview compact background="cave" items={[{ key: rule.id, text: sample, look: rule.style }]} />
          <div className="grid gap-4 md:grid-cols-3">
            <ColorPicker label="Text" value={rule.style.text} onChange={(c) => set({ style: { ...rule.style, text: c } })} />
            <ColorPicker label="Border" value={rule.style.border} onChange={(c) => set({ style: { ...rule.style, border: c } })} />
            <ColorPicker label="Background" alpha value={rule.style.bg} onChange={(c) => set({ style: { ...rule.style, bg: c } })} />
          </div>
          <SoundPicker value={rule.style.sound} onChange={(s) => set({ style: { ...rule.style, sound: s } })} />
          <Checkbox size="sm" label="Keep checking later rules (Continue)" hint="The filter's rules below can still add their beam, icon or sound." isSelected={rule.cont} onChange={(v) => set({ cont: v })} />
        </div>
      ) : (
        <p className="text-sm text-tertiary">Matching items are hidden. Holding Alt in game still shows them.</p>
      )}
    </section>
  );
}
