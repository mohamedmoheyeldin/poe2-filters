/** SoundPlayButton and SoundPicker: the alert sound of a rule, with volume and a preview. */
import { PlayCircle, VolumeX } from "@untitledui/icons";
import type { Sound } from "@filter/style";
import { ALERT_IDS, playAlert } from "@filter/sound";
import { Button } from "@/components/base/buttons/button";
import { NativeSelect } from "@/components/base/select/select-native";
import { Slider } from "@/components/base/slider/slider";

export function SoundPlayButton({ sound, size = "sm" }: { sound: Sound | null | undefined; size?: "sm" | "md" }) {
  return (
    <Button
      size={size}
      color="secondary"
      iconLeading={sound ? PlayCircle : VolumeX}
      isDisabled={!sound}
      onClick={() => sound && playAlert(sound.id, sound.vol)}
      aria-label={sound ? `Play sound ${sound.id}` : "No sound"}
    >
      {sound ? `Sound ${sound.id}` : "No sound"}
    </Button>
  );
}

export function SoundPicker({ value, onChange, isDisabled }: { value: Sound | null | undefined; onChange: (s: Sound | null) => void; isDisabled?: boolean }) {
  return (
    <div className="flex flex-wrap items-end gap-3">
      <NativeSelect
        label="Alert sound"
        size="sm"
        disabled={isDisabled}
        value={value?.id ?? ""}
        onChange={(e) => {
          const id = e.target.value;
          const next = id ? { id, vol: value?.vol ?? 300 } : null;
          onChange(next);
          if (next) playAlert(next.id, next.vol);
        }}
        options={[{ label: "No sound", value: "" }, ...ALERT_IDS.map((id) => ({ label: `Sound ${id}`, value: id }))]}
      />
      <div className="w-40">
        <Slider
          aria-label="Volume"
          isDisabled={isDisabled || !value}
          minValue={0}
          maxValue={300}
          step={10}
          value={value?.vol ?? 300}
          labelPosition="bottom"
          labelFormatter={(v) => `Volume ${v}`}
          onChange={(v) => value && onChange({ ...value, vol: Array.isArray(v) ? v[0] : v })}
          onChangeEnd={(v) => value && playAlert(value.id, Array.isArray(v) ? v[0] : v)}
        />
      </div>
      <SoundPlayButton sound={value} />
      <p className="w-full text-xs text-tertiary">Preview sounds are close stand-ins, one per sound number. In game you hear the real alert sounds.</p>
    </div>
  );
}
