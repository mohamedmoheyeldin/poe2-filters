/**
 * /embed/preview: the home page's preview (FilterPreview: stage row, Random loot, scene, Beams,
 * Hidden items, Minimap, Sound on hover), for the editor (and later the desktop app) to show in a
 * frame, so every place uses the same preview. The host page sends the items (already run through
 * its filter) with postMessage; the frame sends back what the player picks.
 *   host -> frame: { type: "poe2f-preview", items: PreviewItem[], alt?: boolean, empty?: string,
 *                    stage?: string, note?: string, seed?: number }
 *     stage: show the Stage row (campaign / maps / endgame) with this one picked; note: a line under it.
 *     seed: the pile's seed; with it the Loot row (Random loot) shows.
 *   frame -> host: { type: "poe2f-ready" } · { type: "poe2f-rule", key } (Ctrl+click) · { type: "poe2f-pick", key } (click)
 *                  · { type: "poe2f-height", height } · { type: "poe2f-stage", stage } · { type: "poe2f-random" }
 */
import { useEffect, useRef, useState } from "react";
import { RANDOM } from "@filter/loot";
import type { PreviewItem } from "@/components/poe2/loot-preview";
import { DropChoice, FilterPreview, StageChoice } from "@/components/poe2/preview-panel";

const toHost = (msg: unknown) => window.parent.postMessage(msg, location.origin);

export default function EmbedPreview() {
  const [items, setItems] = useState<PreviewItem[] | null>(null);
  const [alt, setAlt] = useState(false);
  const [empty, setEmpty] = useState<string | undefined>();
  const [stage, setStage] = useState<string | undefined>();
  const [note, setNote] = useState<string | undefined>();
  const [seed, setSeed] = useState<number | undefined>();
  // Nothing is drawn (and no height is sent) before the host's first message: drawing a loading
  // scene first, then the Stage row and the real pile, moved everything in the frame as it loaded.
  const started = useRef(false);
  useEffect(() => {
    document.documentElement.style.background = "transparent";
    document.body.style.background = "transparent";
    // The host sizes the frame to the content, so the frame never needs a scroll bar. With one
    // (Windows draws real ones), a frame a few pixels short got narrower, its labels wrapped
    // differently, its height changed, and the two kept resizing each other.
    document.documentElement.style.overflow = "hidden";
    const onMsg = (e: MessageEvent) => {
      if (e.origin !== location.origin || e.source !== window.parent) return;
      const d = e.data as { type?: string; items?: PreviewItem[]; alt?: boolean; empty?: string; stage?: string; note?: string; seed?: number };
      if (d?.type !== "poe2f-preview") return;
      started.current = true;
      if (d.items) setItems(d.items);
      if (d.alt !== undefined) setAlt(d.alt);
      if (d.empty !== undefined) setEmpty(d.empty);
      if ("stage" in d) setStage(d.stage);
      if ("note" in d) setNote(d.note);
      if ("seed" in d) setSeed(d.seed);
    };
    window.addEventListener("message", onMsg);
    toHost({ type: "poe2f-ready" });
    // Tell the host how tall the content is, so the frame never scrolls. Measure <main>, not the
    // document: the document is at least as tall as the frame, so it could never shrink again.
    const main = document.querySelector("main");
    const ro = new ResizeObserver(() => started.current && toHost({ type: "poe2f-height", height: Math.ceil((main ?? document.body).getBoundingClientRect().height) }));
    ro.observe(main ?? document.body);
    return () => { window.removeEventListener("message", onMsg); ro.disconnect(); };
  }, []);
  // The host rolls the pile (and plays its alerts), so Random loot only asks it for another one.
  const drop = seed === undefined ? null : { drop: { scenario: RANDOM.id, seed }, random: () => toHost({ type: "poe2f-random" }) };
  const controls = stage !== undefined || drop ? <>
    {stage !== undefined && <StageChoice value={stage} onChange={(v) => { setStage(v); toHost({ type: "poe2f-stage", stage: v }); }} />}
    {note && <p className="w-full text-center text-sm text-tertiary">{note}</p>}
    {drop && <DropChoice control={drop} />}
  </> : undefined;
  if (items === null) return <main className="p-1" aria-busy="true" />;
  return (
    <main className="p-1">
      <FilterPreview
        controls={controls}
        items={items}
        forceHidden={alt}
        emptyText={empty}
        // The frame sits beside the editor's controls: keep the pile, minimap and Alt chip down to this width.
        narrowBelow={440}
        onRule={(it) => toHost({ type: "poe2f-rule", key: it.key })}
        onSelect={(it) => toHost({ type: "poe2f-pick", key: it.key })}
      />
    </main>
  );
}
