/**
 * Who can update a published filter: the creator picks it when publishing and can change it on the
 * filter page. Values match the API (filters.update_policy).
 */
import { RadioButton, RadioGroup } from "@/components/base/radio-buttons/radio-buttons";

export type UpdatePolicy = "owner" | "review" | "open";

export const POLICY_TEXT: Record<UpdatePolicy, { label: string; hint: string; short: string }> = {
  owner: {
    label: "Only me",
    hint: "Nobody else can change it. Other players can still fork it into their own filter.",
    short: "Only its creator updates this filter",
  },
  review: {
    label: "The community, with my review",
    hint: "Players suggest new versions. Nothing changes until you accept a suggestion.",
    short: "The community suggests updates; the creator reviews each one",
  },
  open: {
    label: "The community, straight away",
    hint: "Players publish new versions directly (brand-new profiles still go through your review). You can restore any earlier version or block a player.",
    short: "The community can update this filter directly",
  },
};

export function UpdatePolicyChoice({ value, onChange, isDisabled }: { value: UpdatePolicy; onChange: (v: UpdatePolicy) => void; isDisabled?: boolean }) {
  return (
    <RadioGroup aria-label="Who can update this filter" value={value} onChange={(v) => onChange(v as UpdatePolicy)} isDisabled={isDisabled} className="gap-3">
      {(Object.keys(POLICY_TEXT) as UpdatePolicy[]).map((k) => (
        <RadioButton key={k} value={k} label={POLICY_TEXT[k].label} hint={POLICY_TEXT[k].hint} />
      ))}
    </RadioGroup>
  );
}
