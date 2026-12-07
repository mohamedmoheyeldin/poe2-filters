/** ColorPicker: an RGBA filter colour (on/off, colour, opacity) with quick presets. */
import type { RGBA } from "@filter/style";
import { fromHex, rgbaCss, toHex } from "@filter/look";
import { Slider } from "@/components/base/slider/slider";
import { Toggle } from "@/components/base/toggle/toggle";
import { cx } from "@/utils/cx";

export const COLOR_PRESETS: { name: string; c: RGBA }[] = [
  { name: "White", c: [255, 255, 255, 255] },
  { name: "Black", c: [0, 0, 0, 255] },
  { name: "Red", c: [205, 40, 40, 255] },
  { name: "Orange", c: [236, 124, 28, 255] },
  { name: "Yellow", c: [232, 212, 70, 255] },
  { name: "Purple", c: [132, 52, 212, 255] },
  { name: "Blue", c: [60, 110, 230, 255] },
  { name: "Green", c: [60, 170, 80, 255] },
  { name: "Unique brown", c: [175, 96, 37, 255] },
  { name: "Currency tan", c: [170, 158, 130, 255] },
];

export interface ColorPickerProps {
  label: string;
  value: RGBA | null | undefined;
  onChange: (c: RGBA | null) => void;
  /** Show the opacity slider (backgrounds). */
  alpha?: boolean;
  isDisabled?: boolean;
}

export function ColorPicker({ label, value, onChange, alpha = false, isDisabled }: ColorPickerProps) {
  const on = !!value && (value[3] ?? 255) > 0;
  const id = `cp-${label.replace(/\W/g, "")}`;
  return (
    <div className={cx("flex flex-col gap-2", isDisabled && "opacity-50")}>
      <div className="flex items-center gap-3">
        <Toggle size="sm" label={label} isSelected={on} isDisabled={isDisabled} onChange={(v) => onChange(v ? (value && (value[3] ?? 255) > 0 ? value : [255, 255, 255, 255]) : null)} />
        <label htmlFor={id} className="sr-only">{`${label} colour`}</label>
        <input
          id={id}
          type="color"
          disabled={!on || isDisabled}
          value={toHex(value)}
          onChange={(e) => onChange(fromHex(e.target.value, value?.[3] ?? 255))}
          className="h-8 w-10 cursor-pointer rounded-md border border-primary bg-transparent p-0.5 disabled:cursor-not-allowed"
        />
        <span className="text-xs text-tertiary tabular-nums">{on ? `${value![0]} ${value![1]} ${value![2]} ${value![3] ?? 255}` : "off"}</span>
      </div>
      {on && (
        <div className="flex flex-wrap gap-1.5" role="group" aria-label={`${label} presets`}>
          {COLOR_PRESETS.map((p) => (
            <button
              key={p.name}
              type="button"
              title={p.name}
              aria-label={`${label}: ${p.name}`}
              disabled={isDisabled}
              onClick={() => onChange([p.c[0], p.c[1], p.c[2], value?.[3] ?? 255])}
              className="size-5 rounded-md border border-primary outline-focus-ring focus-visible:outline-2"
              style={{ background: rgbaCss(p.c) }}
            />
          ))}
        </div>
      )}
      {alpha && on && (
        <div className="w-48">
          <Slider
            aria-label={`${label} opacity`}
            minValue={0}
            maxValue={255}
            value={value![3] ?? 255}
            labelPosition="bottom"
            labelFormatter={(v) => `Opacity ${Math.round((v / 255) * 100)}%`}
            onChange={(v) => onChange([value![0], value![1], value![2], Array.isArray(v) ? v[0] : v])}
          />
        </div>
      )}
    </div>
  );
}
