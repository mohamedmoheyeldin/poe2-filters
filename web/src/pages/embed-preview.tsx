/**
 * /embed/preview: only the loot scene, for the editor (and later the desktop app) to show in a
 * frame, so every place uses the same preview (FilterPreview, as on the home page). The host page sends the items (already run
 * through its filter) with postMessage; Ctrl+click on a label sends the item key back.
 *   host -> frame: { type: "poe2f-preview", items: PreviewItem[], alt?: boolean, empty?: string }
 *   frame -> host: { type: "poe2f-ready" } · { type: "poe2f-rule", key } (Ctrl+click) · { type: "poe2f-pick", key } (click) · { type: "poe2f-height", height }
 */
import { useEffect, useState } from "react";
import type { PreviewItem } from "@/components/poe2/loot-preview";
import { FilterPreview } from "@/components/poe2/preview-panel";

export default function EmbedPreview() {
  const [items, setItems] = useState<PreviewItem[] | null>(null);
  const [alt, setAlt] = useState(false);
  const [empty, setEmpty] = useState<string | undefined>();
  useEffect(() => {
    document.documentElement.style.background = "transparent";
    document.body.style.background = "transparent";
    const onMsg = (e: MessageEvent) => {
      if (e.origin !== location.origin || e.source !== window.parent) return;
      const d = e.data as { type?: string; items?: PreviewItem[]; alt?: boolean; empty?: string };
      if (d?.type !== "poe2f-preview") return;
      if (d.items) setItems(d.items);
      if (d.alt !== undefined) setAlt(d.alt);
      if (d.empty !== undefined) setEmpty(d.empty);
    };
    window.addEventListener("message", onMsg);
    window.parent.postMessage({ type: "poe2f-ready" }, location.origin);
    // Tell the host how tall the content is, so the frame never scrolls. Measure <main>, not the
    // document: the document is at least as tall as the frame, so it could never shrink again.
    const main = document.querySelector("main");
    const ro = new ResizeObserver(() => window.parent.postMessage({ type: "poe2f-height", height: Math.ceil((main ?? document.body).getBoundingClientRect().height) }, location.origin));
    ro.observe(main ?? document.body);
    return () => { window.removeEventListener("message", onMsg); ro.disconnect(); };
  }, []);
  return (
    <main className="p-1">
      <FilterPreview
        items={items ?? []}
        isLoading={items === null}
        forceHidden={alt}
        emptyText={empty}
        onRule={(it) => window.parent.postMessage({ type: "poe2f-rule", key: it.key }, location.origin)}
        onSelect={(it) => window.parent.postMessage({ type: "poe2f-pick", key: it.key }, location.origin)}
      />
    </main>
  );
}
