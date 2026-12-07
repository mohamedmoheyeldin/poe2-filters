/**
 * /campaign: a checklist of every permanent campaign reward (passive points, resistances, spirit,
 * life, choices), ticked off in this browser. The list is cloud/src/shared/campaign.ts.
 */
import { useEffect, useState } from "react";
import { ACTS, CAMPAIGN, type RewardKind } from "@shared/campaign";
import { Badge } from "@/components/base/badges/badges";
import { Button } from "@/components/base/buttons/button";
import { Checkbox } from "@/components/base/checkbox/checkbox";
import { PageHeader, Panel, Section, SiteShell } from "@/components/site-shell";

const KEY = "poe2f.campaign";
const KIND: Record<RewardKind, { label: string; color: "brand" | "success" | "error" | "blue" | "gray" | "purple" }> = {
  points: { label: "Passive points", color: "brand" },
  resist: { label: "Resistance", color: "error" },
  spirit: { label: "Spirit", color: "blue" },
  life: { label: "Life", color: "success" },
  choice: { label: "Your choice", color: "purple" },
  other: { label: "Bonus", color: "gray" },
};

function load(): Record<string, boolean> {
  try {
    return JSON.parse(localStorage.getItem(KEY) || "{}") as Record<string, boolean>;
  } catch {
    return {};
  }
}

export default function Campaign() {
  const [done, setDone] = useState<Record<string, boolean>>(load);
  const [hideDone, setHideDone] = useState(false);
  useEffect(() => {
    localStorage.setItem(KEY, JSON.stringify(done));
  }, [done]);

  const got = CAMPAIGN.filter((r) => done[r.id]);
  const points = got.reduce((n, r) => n + (r.points ?? 0), 0);
  const allPoints = CAMPAIGN.reduce((n, r) => n + (r.points ?? 0), 0);
  const resists = got.filter((r) => r.kind === "resist").length;

  return (
    <SiteShell active="/campaign">
      <PageHeader
        kicker="Don't miss a single point"
        title="Campaign rewards checklist"
        lead="Every permanent reward in the campaign: passive points, resistances, spirit, life and the bonuses you choose. Check them off as you go. Your check marks stay in this browser."
        actions={<Button size="lg" color="secondary" href="/filters?purpose=leveling">Leveling filters</Button>}
      >
        <p className="text-sm text-tertiary" aria-live="polite">
          {got.length} of {CAMPAIGN.length} done · {points} of {allPoints} weapon set passive points · {resists} of {CAMPAIGN.filter((r) => r.kind === "resist").length} resistance rewards
        </p>
      </PageHeader>
      <Section label="Options">
        <div className="flex flex-wrap items-center justify-center gap-4">
          <Checkbox label="Hide what I've done" isSelected={hideDone} onChange={setHideDone} />
          <Button size="sm" color="secondary" onClick={() => { if (confirm("Start a new character? This clears every check mark.")) setDone({}); }}>New character</Button>
        </div>
      </Section>
      {ACTS.map((act, i) => {
        const list = CAMPAIGN.filter((r) => r.act === act && !(hideDone && done[r.id]));
        const total = CAMPAIGN.filter((r) => r.act === act);
        return (
          <Section key={act} title={act} lead={`${total.filter((r) => done[r.id]).length} of ${total.length} done`} last={i === ACTS.length - 1}>
            {list.length ? (
              <div className="flex flex-col gap-2">
                {list.map((r) => (
                  <Panel align="start" key={r.id} className={done[r.id] ? "opacity-60" : undefined}>
                    <div className="flex flex-wrap items-start gap-3">
                      <Checkbox aria-label={`${r.area}: ${r.reward}`} size="md" isSelected={!!done[r.id]} onChange={(v) => setDone((d) => ({ ...d, [r.id]: v }))} />
                      <div className="min-w-0 flex-1">
                        <p className="text-md font-semibold text-primary">{r.reward}</p>
                        <p className="text-sm text-secondary"><b>{r.area}</b>: {r.how}</p>
                      </div>
                      <Badge size="sm" color={KIND[r.kind].color}>{KIND[r.kind].label}</Badge>
                    </div>
                  </Panel>
                ))}
              </div>
            ) : (
              <p className="text-md text-tertiary">All done here.</p>
            )}
          </Section>
        );
      })}
      <Section last label="Notes">
        <p className="max-w-3xl text-sm text-tertiary">
          Covers Acts 1 to 4 and the three Interludes. Acts 5 and 6 arrive with Path of Exile 2 1.0 on 11 December 2026, and we'll add their rewards once they're confirmed in game.
          Compiled from community guides; if something's wrong, <a className="underline" href="/contact">tell us</a>.
        </p>
      </Section>
    </SiteShell>
  );
}
