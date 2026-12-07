/**
 * /publish: publish the filter open in the editor (its draft lives in this browser). Required
 * fields with live hints (Publish stays disabled until they're fine), what it changes, a preview,
 * and clear answers for every outcome of the save pipeline.
 */
import { useEffect, useMemo, useState } from "react";
import type { Recipe } from "@filter/recipe";
import { applyRecipe } from "@filter/recipe";
import { freshSheet, isPriceSheet, type PriceSheet } from "@filter/prices";
import { PricesNote } from "@/components/poe2/prices-note";
import { summaryFromRecipe } from "@filter/summary";
import { PURPOSES, STRICTNESS, STRICTNESS_NAMES, type Strictness } from "@shared/lists";
import { checkFields, DESCRIPTION_MIN, type PublishFields } from "@shared/manifest";
import { Button } from "@/components/base/buttons/button";
import { Checkbox } from "@/components/base/checkbox/checkbox";
import { Input } from "@/components/base/input/input";
import { TextArea } from "@/components/base/textarea/textarea";
import { DiffView } from "@/components/poe2/community";
import { FilterPreview, useDrop } from "@/components/poe2/preview-panel";
import { ClassAscendancyPicker } from "@/components/poe2/pickers";
import { KeyBackup, PublisherName, PublisherSetup, Turnstile, turnstileReady } from "@/components/poe2/publisher";
import { PageHeader, Panel, Section, SiteShell } from "@/components/site-shell";
import { api, ApiError } from "@/lib/api";
import { savedPublisher, type SavedPublisher } from "@/lib/publisher";
import { previewFromText } from "@/lib/preview";
import { suggest, type Field, type Published } from "@/lib/autofill";
import { CommunityUpdate } from "@/components/poe2/community-update";
import { UpdatePolicyChoice, type UpdatePolicy } from "@/components/poe2/update-policy";

interface Draft {
  id: string;
  name: string;
  recipe: Recipe;
  forkOf?: string;
  publishedId?: string;
  /** Set when updating another player's filter (opened from its page with "Update this filter"). */
  updateOf?: { id: string; name: string; version: string };
}
const LS = "poe2f.editor.current";
/** /publish?module=1: a module from the editor's Advanced tab instead of the whole filter. */
const MODULE_LS = "poe2f.publish.module";
const isModule = typeof location !== "undefined" && new URLSearchParams(location.search).get("module") === "1";
const readDraft = (): Draft | null => {
  try {
    return JSON.parse(localStorage.getItem(isModule ? MODULE_LS : LS) || "null");
  } catch {
    return null;
  }
};

type Outcome =
  | { kind: "none" }
  | { kind: "sending" }
  | { kind: "error"; message: string; problems?: { line: number; message: string }[]; existing?: { id: string; name: string } }
  | { kind: "near"; message: string; similar: { id: string; name: string; author: string }[] };

export default function Publish() {
  const [draft] = useState<Draft | null>(readDraft);
  if (draft?.updateOf && !isModule) return <CommunityUpdate draft={draft as Draft & { updateOf: NonNullable<Draft["updateOf"]> }} storageKey={LS} />;
  return <PublishOwn />;
}

function PublishOwn() {
  const [pub, setPub] = useState<SavedPublisher | null>(savedPublisher);
  const [fresh, setFresh] = useState(false);
  const [token, setToken] = useState<string | null>(null);
  const [reset, setReset] = useState(0);
  const [draft] = useState<Draft | null>(readDraft);
  const [base, setBase] = useState<string | null>(null);
  // Today's prices, so the preview sorts currency the way the published file will.
  const [prices, setPrices] = useState<PriceSheet | null>(null);
  const [skin, setSkin] = useState(false);
  // Shown in the file's header: "customized by <co-author> with poe2filters.com".
  const [coauthor, setCoauthor] = useState<string>(draft?.recipe.meta?.coauthor ?? "");
  const [f, setF] = useState<PublishFields>(() => ({
    name: draft?.name ?? "",
    description: "",
    purpose: [],
    classes: ["Any"],
    ascendancies: [],
    buildTags: [],
    strictness: STRICTNESS[draft?.recipe.base.level ?? 2] as Strictness,
    gameVersion: "0.5",
    changelog: "",
  }));
  const [tags, setTags] = useState("");
  // Suggestions from the filter: where each came from, and which fields the player has changed (never overwritten).
  const [from, setFrom] = useState<Partial<Record<Field, string>>>({});
  const [touched, setTouched] = useState<Set<Field>>(() => new Set());
  const [published, setPublished] = useState<(Published & { recipe?: Recipe | null }) | null | undefined>(draft?.publishedId ? undefined : null);
  const [out, setOut] = useState<Outcome>({ kind: "none" });
  const [policy, setPolicy] = useState<UpdatePolicy>("owner");

  useEffect(() => {
    if (draft) {
      fetch(`/api/editor/base?level=${draft.recipe.base.level}&style=${encodeURIComponent(draft.recipe.base.style)}`, { credentials: "same-origin" })
        .then((r) => (r.ok ? r.text() : null))
        .then(setBase)
        .catch(() => setBase(null));
      fetch("/api/prices", { credentials: "same-origin" })
        .then((r) => (r.ok ? r.json() : null))
        .then((p) => setPrices(isPriceSheet(p) ? freshSheet(p, Date.now() / 1000) : null))
        .catch(() => setPrices(null));
      if (draft.publishedId) {
        fetch(`/api/filters/${encodeURIComponent(draft.publishedId)}`, { credentials: "same-origin" })
          .then((r) => (r.ok ? r.json() : null))
          .then((d) => {
            setPublished(d ?? null);
            if (d?.updatePolicy) setPolicy(d.updatePolicy);
          })
          .catch(() => setPublished(null));
      }
    }
  }, []);

  const recipe: Recipe | null = useMemo(() => {
    if (!draft) return null;
    const r: Recipe = skin ? { v: 1, base: draft.recipe.base, styles: draft.recipe.styles, fontShift: draft.recipe.fontShift } : draft.recipe;
    const meta = { ...(r.meta ?? {}) };
    if (coauthor.trim()) meta.coauthor = coauthor.trim().slice(0, 40); else delete meta.coauthor;
    return { ...r, ...(Object.keys(meta).length ? { meta } : {}) } as Recipe;
  }, [draft, skin, coauthor]);
  const summary = useMemo(() => (base && recipe ? summaryFromRecipe(base, recipe) : []), [base, recipe]);
  const drop = useDrop();
  const previewText = useMemo(() => (base && recipe ? applyRecipe(base, recipe, f.name, { prices }).text : ""), [base, recipe, prices]);
  const preview = useMemo(() => (previewText ? previewFromText(previewText, 80, drop.drop) : []), [previewText, drop.drop]);
  const problems = checkFields(f);
  const problem = (k: keyof PublishFields) => problems.find((p) => p.field === k)?.message;
  const set = (p: Partial<PublishFields>) => {
    setF((x) => ({ ...x, ...p }));
    setTouched((t) => new Set([...t, ...(Object.keys(p) as Field[])]));
  };
  const before = useMemo(() => (base && published?.recipe ? summaryFromRecipe(base, published.recipe) : null), [base, published]);
  const ready = base !== null && published !== undefined && !!recipe;
  function fill(all: boolean) {
    if (!draft || !recipe) return;
    const s = suggest(recipe, draft.name, summary, published, before);
    const keep = all ? new Set<Field>() : touched;
    const picked = Object.fromEntries(Object.entries(s.fields).filter(([k]) => !keep.has(k as Field))) as Partial<PublishFields>;
    setF((x) => ({ ...x, ...picked }));
    if (picked.buildTags) setTags(picked.buildTags.join(", "));
    setFrom((x) => ({ ...(all ? {} : x), ...Object.fromEntries(Object.entries(s.from).filter(([k]) => !keep.has(k as Field))) }));
    if (all) setTouched(new Set());
  }
  // Fill in once everything it needs has loaded, and again if the skin switch changes the changes.
  useEffect(() => { if (ready) fill(false); }, [ready, summary]);
  const src = (k: Field) => (from[k] && !touched.has(k) ? `Filled in from ${from[k]}. Change it if you like.` : undefined);

  async function submit(confirmNear = false) {
    if (!draft || !recipe || !pub) return;
    if (!(await turnstileReady(token))) { setOut({ kind: "error", message: "Finish the robot check first." }); return; }
    setOut({ kind: "sending" });
    try {
      const r = await api<{ manifest: { id: string } }>("/api/publish", {
        method: "POST",
        body: { filterId: draft.publishedId, kind: isModule ? "module" : skin ? "skin" : "filter", fields: f, recipe, forkOf: draft.forkOf, confirmNear, updatePolicy: policy, turnstile: token },
      });
      localStorage.setItem(isModule ? MODULE_LS : LS, JSON.stringify({ ...draft, publishedId: r.manifest.id }));
      location.href = `/f/${r.manifest.id}`;
    } catch (e) {
      const err = e as ApiError;
      const data = (err.data ?? {}) as { problems?: { line: number; message: string }[]; similar?: { id: string; name: string; author: string }[]; existing?: { id: string; name: string } };
      if (err.code === "near_duplicate" && data.similar) setOut({ kind: "near", message: err.message, similar: data.similar });
      else setOut({ kind: "error", message: err.message, problems: data.problems, existing: data.existing });
      setReset((n) => n + 1);
    }
  }

  if (!draft) {
    return (
      <SiteShell active="/publish">
        <PageHeader kicker="Share it with everyone" title="Publish a filter" lead="There's no filter open in the editor on this browser yet. Make one there, then press Publish." actions={<Button size="lg" href="/editor">Open the editor</Button>} />
      </SiteShell>
    );
  }

  return (
    <SiteShell active="/publish">
      <PageHeader
        kicker="Share it with everyone"
        title={isModule ? (draft.publishedId ? "Publish a new version of your module" : "Publish your module") : draft.publishedId ? "Publish a new version" : "Publish your filter"}
        lead="Everyone can see, rate and download published filters. Only filters that really change something are listed; the originals are already here."
        actions={<Button size="lg" color="secondary" href="/editor">Back to the editor</Button>}
      />

      <Section title="Publishing as" lead="Your name and avatar on the filter, and the key that lets you update it later.">
        {pub ? (
          <>
            <Panel>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <PublisherName p={{ ...pub.publisher }} size={36} />
                <a className="text-md text-brand-secondary underline" href="/publisher">Change name, avatar or key</a>
              </div>
            </Panel>
            {(fresh || !pub.backedUp) && <KeyBackup saved={pub} fresh onBackedUp={() => { setFresh(false); setPub({ ...pub, backedUp: true }); }} />}
          </>
        ) : (
          <PublisherSetup onReady={(v, isNew) => { setPub(v); setFresh(isNew); }} />
        )}
      </Section>

      <Section title="1. About your filter" lead="A name, what it's for, and who it's for. Players search by these.">
        <Panel>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-md text-secondary">
              {ready ? "I filled in what I could from your filter: its name, stage, class, look and changes. Every field is yours to change, and I never overwrite what you type." : "Reading your filter to fill in the fields…"}
            </p>
            <Button color="secondary" size="sm" isDisabled={!ready} onClick={() => fill(true)}>Fill in again from my filter</Button>
          </div>
        </Panel>
        <Panel align="start">
          <Input label="Name" value={f.name} onChange={(v) => set({ name: v })} isInvalid={!!problem("name") && f.name.length > 0} hint={problem("name") ?? src("name") ?? "Unique among your filters, and not another author's name"} isRequired />
          <Input label="Co-author (optional)" value={coauthor} onChange={(v) => setCoauthor(v.slice(0, 40))} placeholder="Your player name"
            hint={recipe && (!recipe.look || recipe.look.id === "neversink")
              ? `The file will say: "Original filter by NeverSink, customized ${coauthor.trim() ? `by ${coauthor.trim()} ` : ""}with poe2filters.com".`
              : "Shown in the file's header next to poe2filters.com."} />
          <TextArea label="Description" value={f.description} onChange={(v) => set({ description: v })} rows={3} isRequired
            hint={problem("description") ?? `${f.description.trim().length} characters${src("description") ? ` · ${src("description")}` : ""}`} isInvalid={!!problem("description") && f.description.length > 0}
            placeholder={`What's it for and what's special? At least ${DESCRIPTION_MIN} characters.`} />
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-sm font-medium text-secondary">Purpose</legend>
            <div className="flex flex-wrap gap-4">
              {Object.entries(PURPOSES).map(([k, l]) => (
                <Checkbox key={k} label={l} isSelected={f.purpose.includes(k)} onChange={(v) => set({ purpose: v ? [...f.purpose, k] : f.purpose.filter((p) => p !== k) })} />
              ))}
            </div>
            {(problem("purpose") ?? src("purpose")) && <p className="text-sm text-tertiary">{problem("purpose") ?? src("purpose")}</p>}
          </fieldset>
        </Panel>
        <Panel align="start" title="Class">
          <p className="text-md text-tertiary">Pick the class it's made for, or leave it on Any.{src("classes") ? ` ${src("classes")}` : ""}</p>
          <ClassAscendancyPicker cls={f.classes[0] ?? "Any"} ascendancy={f.ascendancies[0] ?? null} onChange={(c, a) => set({ classes: [c], ascendancies: a ? [a] : [] })} />
        </Panel>
        <Panel align="start">
          <Input label="Build tags (optional)" value={tags} placeholder="bow, lightning" hint={problem("buildTags") ?? src("buildTags") ?? "Short words, separated by commas"}
            onChange={(v) => { setTags(v); set({ buildTags: v.split(",").map((t) => t.trim().toLowerCase()).filter(Boolean) }); }} />
          <div className="flex flex-wrap items-end gap-6">
            <Input label="Game version" value={f.gameVersion} onChange={(v) => set({ gameVersion: v })} isInvalid={!!problem("gameVersion")} hint={problem("gameVersion") ?? src("gameVersion")} />
            <p className="pb-2 text-md text-secondary">Strictness: <b className="text-primary">{STRICTNESS_NAMES[f.strictness]}</b> (from the editor)</p>
          </div>
          {draft.publishedId && <TextArea label="What's new in this version" value={f.changelog ?? ""} onChange={(v) => set({ changelog: v })} rows={4} hint={src("changelog")} />}
          {!isModule && <Checkbox label="Share only the looks (a skin)" hint="Others can apply your colours, sizes, beams and sounds to their own filter." isSelected={skin} onChange={setSkin} />}
          {isModule && <p className="text-md text-tertiary">A module is a set of changes other players add on top of their own filter: tier moves, looks, mod lists, custom rules and global edits.</p>}
        </Panel>
        <Panel align="start" title="Who can update it">
          <p className="text-md text-tertiary">Let other players keep your {isModule ? "module" : "filter"} up to date, or keep it to yourself. You can change this later on its page.</p>
          <UpdatePolicyChoice value={policy} onChange={setPolicy} />
        </Panel>
      </Section>

      <Section title="2. What it changes" lead="Worked out from your edits, compared with NeverSink's filter. Players see this list.">
        <Panel>
          {base === null ? <p className="text-md text-tertiary">Loading NeverSink's filter to compare…</p> : <DiffView lines={summary} limit={15} />}
        </Panel>
        {base !== null && summary.length === 0 && <p className="text-md text-warning-primary">Nothing is changed yet. Change at least one thing in the editor first.</p>}
      </Section>

      <Section title="3. How it looks" lead="Sample drops through your filter, hidden items included.">
        <FilterPreview items={preview} isLoading={base === null} showHidden drop={drop} />
      </Section>

      <Section last title="4. Publish" lead="A quick robot check, then it's live for everyone.">
        {out.kind === "error" && (
          <Panel tone="error" role="alert">
            <p className="text-md text-primary">{out.message}</p>
            {out.existing && <p className="text-md text-secondary">See it here: <a className="underline" href={`/f/${out.existing.id}`}>{out.existing.name}</a>. You can rate or fork it instead.</p>}
            {out.problems && <ul className="list-disc pl-5 text-md text-secondary">{out.problems.slice(0, 10).map((p, i) => <li key={i}>Line {p.line}: {p.message}</li>)}</ul>}
          </Panel>
        )}
        {out.kind === "near" && (
          <Panel tone="warning" role="alert">
            <p className="text-md text-primary">{out.message}</p>
            <ul className="flex flex-col gap-1 text-md">
              {out.similar.map((s) => <li key={s.id}><a className="font-semibold text-secondary underline" href={`/f/${s.id}`}>{s.name}</a> <span className="text-tertiary">by {s.author}</span></li>)}
            </ul>
            <div><Button color="secondary" onClick={() => submit(true)}>My changes are different on purpose: publish anyway</Button></div>
          </Panel>
        )}
        {recipe && <PricesNote economy={recipe.economy} priceRules={recipe.priceRules} prices={prices} after="Publishing builds the file with these prices." />}
        <Turnstile onToken={setToken} resetSignal={reset} />
        <div className="flex flex-wrap items-center gap-3">
          <Button size="lg" isDisabled={!pub || problems.length > 0 || summary.length === 0} isLoading={out.kind === "sending"} onClick={() => submit(false)}>
            {draft.publishedId ? "Publish new version" : "Publish"}
          </Button>
          {problems.length > 0 && <p className="text-md text-tertiary">To publish: {problems.map((p) => p.message.toLowerCase()).join("; ")}.</p>}
        </div>
      </Section>
    </SiteShell>
  );
}
