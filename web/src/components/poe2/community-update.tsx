/**
 * /publish when the editor holds an update to another player's filter (its creator lets the
 * community update it). Only "what you changed" is asked: the name, description and tags stay the
 * creator's. Depending on the creator's setting it goes live straight away or waits as a suggestion.
 */
import { useEffect, useMemo, useState } from "react";
import type { Recipe } from "@filter/recipe";
import { applyRecipe } from "@filter/recipe";
import { freshSheet, isPriceSheet, type PriceSheet } from "@filter/prices";
import { summaryFromRecipe } from "@filter/summary";
import type { DiffLine } from "@shared/manifest";
import { Button } from "@/components/base/buttons/button";
import { TextArea } from "@/components/base/textarea/textarea";
import { DiffView } from "@/components/poe2/community";
import { FilterPreview, useDrop } from "@/components/poe2/preview-panel";
import { KeyBackup, PublisherName, PublisherSetup, Turnstile, turnstileReady } from "@/components/poe2/publisher";
import { POLICY_TEXT, type UpdatePolicy } from "@/components/poe2/update-policy";
import { PageHeader, Panel, Section, SiteShell } from "@/components/site-shell";
import { api, ApiError } from "@/lib/api";
import { savedPublisher, type SavedPublisher } from "@/lib/publisher";
import { previewFromText } from "@/lib/preview";

interface Target {
  id: string;
  name: string;
  version: string;
  author: string;
  authorTag: string | null;
  authorAvatar: string | null;
  authorId: string | null;
  recipe: Recipe | null;
  updatePolicy: UpdatePolicy;
  canUpdate: "owner" | "direct" | "suggest" | null;
  canUpdateWhy: string | null;
  blockedFromUpdating: boolean;
}

/** Lines in `next` that aren't in `prev`, then the ones that went away (same as the server's version history). */
function delta(prev: DiffLine[], next: DiffLine[]): DiffLine[] {
  const k = (l: DiffLine) => `${l.area}\u0000${l.change}`;
  const had = new Set(prev.map(k));
  const has = new Set(next.map(k));
  return [...next.filter((l) => !had.has(k(l))), ...prev.filter((l) => !has.has(k(l))).map((l) => ({ area: l.area, change: `No longer: ${l.change.charAt(0).toLowerCase()}${l.change.slice(1)}` }))];
}

export function CommunityUpdate({ draft, storageKey }: { draft: { name: string; recipe: Recipe; updateOf: { id: string; name: string; version: string } }; storageKey: string }) {
  const [pub, setPub] = useState<SavedPublisher | null>(savedPublisher);
  const [fresh, setFresh] = useState(false);
  const [t, setT] = useState<Target | null | undefined>(undefined);
  const [base, setBase] = useState<string | null>(null);
  const [prices, setPrices] = useState<PriceSheet | null>(null);
  const [note, setNote] = useState("");
  const [token, setToken] = useState<string | null>(null);
  const [reset, setReset] = useState(0);
  const [state, setState] = useState<{ kind: "none" | "sending" } | { kind: "error"; message: string }>({ kind: "none" });

  useEffect(() => {
    // Ask with the key, so the page knows whether this player may publish directly or suggests.
    api<Target>(`/api/filters/${encodeURIComponent(draft.updateOf.id)}`).then(setT).catch(() => setT(null));
    fetch(`/api/editor/base?level=${draft.recipe.base.level}&style=${encodeURIComponent(draft.recipe.base.style)}`, { credentials: "same-origin" })
      .then((r) => (r.ok ? r.text() : null)).then(setBase).catch(() => setBase(null));
    fetch("/api/prices", { credentials: "same-origin" })
      .then((r) => (r.ok ? r.json() : null)).then((p) => setPrices(isPriceSheet(p) ? freshSheet(p, Date.now() / 1000) : null)).catch(() => setPrices(null));
  }, [pub?.key]);

  const changes = useMemo(() => {
    if (!base || !t?.recipe) return [];
    return delta(summaryFromRecipe(base, t.recipe), summaryFromRecipe(base, draft.recipe));
  }, [base, t]);
  const drop = useDrop();
  const previewText = useMemo(() => (base ? applyRecipe(base, draft.recipe, t?.name ?? draft.name, { prices }).text : ""), [base, t, prices]);
  const preview = useMemo(() => (previewText ? previewFromText(previewText, 80, drop.drop) : []), [previewText, drop.drop]);
  const suggest = t?.canUpdate === "suggest";

  async function submit() {
    if (!t || !pub) return;
    if (!(await turnstileReady(token))) { setState({ kind: "error", message: "Finish the robot check first." }); return; }
    setState({ kind: "sending" });
    try {
      const r = await api<{ manifest?: { id: string }; suggestion?: { id: string } }>("/api/publish", {
        method: "POST",
        body: { filterId: t.id, onVersion: draft.updateOf.version, fields: { changelog: note.trim() }, recipe: draft.recipe, turnstile: token },
      });
      // The editor's copy goes back to being the player's own filter.
      const { updateOf: _u, ...rest } = draft;
      localStorage.setItem(storageKey, JSON.stringify(rest));
      location.href = `/f/${t.id}${r.suggestion ? "?suggested=1#updates" : "#updates"}`;
    } catch (e) {
      setState({ kind: "error", message: (e as ApiError).message });
      setReset((n) => n + 1);
    }
  }

  const header = (lead: React.ReactNode, actions?: React.ReactNode) => (
    <PageHeader kicker="Community update" title={`Update “${t?.name ?? draft.updateOf.name}”`} lead={lead}
      back={{ href: `/f/${draft.updateOf.id}`, label: "Back to the filter" }}
      actions={actions ?? <Button size="lg" color="secondary" href="/editor">Back to the editor</Button>} />
  );

  if (t === undefined) return <SiteShell active="/filters">{header("Loading the filter…")}</SiteShell>;
  if (t === null || t.canUpdate === null || t.canUpdate === "owner") {
    const why = t === null ? "This filter doesn't exist any more."
      : t.blockedFromUpdating ? "The creator of this filter has stopped you from updating it. You can still fork it into your own filter."
      : t.canUpdate === "owner" ? "This is your own filter: publish a new version of it from the editor instead."
      : "Its creator has chosen to be the only one who updates it. You can fork it into your own filter instead.";
    return (
      <SiteShell active="/filters">
        {header(why, <Button size="lg" href={`/editor#fork=${draft.updateOf.id}`}>Fork it instead</Button>)}
      </SiteShell>
    );
  }

  return (
    <SiteShell active="/filters">
      {header(<>
        A filter by <PublisherName p={{ id: t.authorId, displayName: t.author, tag: t.authorTag, avatar: t.authorAvatar }} size={24} />. {POLICY_TEXT[t.updatePolicy].short}.{" "}
        {suggest
          ? t.canUpdateWhy === "new_profile"
            ? "Your publisher profile is less than a day old, so your update goes to the creator as a suggestion first."
            : "Your update goes to the creator as a suggestion; it goes live when they accept it."
          : "Your update goes live straight away, credited to you in the filter's history."}
      </>)}

      <Section title="Updating as" lead="Your name shows next to this version in the filter's history.">
        {pub ? (
          <>
            <Panel><PublisherName p={{ ...pub.publisher }} size={36} /></Panel>
            {(fresh || !pub.backedUp) && <KeyBackup saved={pub} fresh onBackedUp={() => { setFresh(false); setPub({ ...pub, backedUp: true }); }} />}
          </>
        ) : (
          <PublisherSetup onReady={(v, isNew) => { setPub(v); setFresh(isNew); }} />
        )}
      </Section>

      <Section title="1. What you changed" lead={`Compared with version ${t.version}, the one players download now.`}>
        {t.version !== draft.updateOf.version && (
          <Panel tone="warning" role="alert"><p className="text-md text-secondary">The filter changed to version {t.version} after you opened it (you started from {draft.updateOf.version}). Your update replaces it; open it in the editor again if you want to start from the newest one.</p></Panel>
        )}
        <Panel>{base === null ? <p className="text-md text-tertiary">Comparing…</p> : <DiffView lines={changes} base={`version ${t.version}`} limit={15} />}</Panel>
        <Panel align="start">
          <TextArea label="What's new in this version" value={note} onChange={setNote} rows={3} isRequired maxLength={400}
            hint="The creator and players read this in the version history." placeholder="e.g. Shows Distilled Emotions again; quieter Exalt sound" />
        </Panel>
      </Section>

      <Section title="2. How it looks" lead="Sample drops through the updated filter.">
        <FilterPreview items={preview} isLoading={base === null} showHidden drop={drop} />
      </Section>

      <Section last title={suggest ? "3. Send your suggestion" : "3. Publish your update"} lead="A quick robot check first.">
        {state.kind === "error" && <Panel tone="error" role="alert"><p className="text-md text-primary">{state.message}</p></Panel>}
        <Turnstile onToken={setToken} resetSignal={reset} />
        <div className="flex flex-wrap items-center gap-3">
          <Button size="lg" isDisabled={!pub || note.trim().length < 5 || (base !== null && changes.length === 0)} isLoading={state.kind === "sending"} onClick={submit}>
            {suggest ? "Send suggestion to the creator" : "Publish update"}
          </Button>
          {note.trim().length < 5 && <p className="text-md text-tertiary">Say what you changed first.</p>}
          {base !== null && changes.length === 0 && <p className="text-md text-tertiary">Nothing differs from version {t.version} yet.</p>}
        </div>
      </Section>
    </SiteShell>
  );
}
