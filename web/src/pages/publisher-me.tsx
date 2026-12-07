/**
 * /publisher: your publisher profile in this browser. Without a key: what a publisher profile and
 * its key are, then make one or bring in a key. With one: your profile as players see it, your
 * numbers, the profile form (name, avatar, bio, links), your filters, and the key with its safety
 * actions.
 */
import { useEffect, useMemo, useState } from "react";
import { Edit05, LinkExternal01, Plus } from "@untitledui/icons";
import { Button } from "@/components/base/buttons/button";
import { Input } from "@/components/base/input/input";
import { TextArea } from "@/components/base/textarea/textarea";
import { RatingStars } from "@/components/poe2/community";
import { AvatarPicker, KeyBackup, KeySteps, PublisherAvatar, PublisherLinks, PublisherSetup, StatPlates } from "@/components/poe2/publisher";
import { Disclosure, PageHeader, Panel, Section, SiteShell } from "@/components/site-shell";
import { EmptyPanel, Skeleton } from "@/components/poe2/states";
import { api, ApiError, filterHref } from "@/lib/api";
import { BIO_MAX, LINKS_MAX, forgetPublisher, savedPublisher, savePublisher, type Publisher, type SavedPublisher } from "@/lib/publisher";

interface Mine {
  id: string; slug: string; name: string; version: string; status: string; downloads: number;
  rating?: number | null; ratingCount?: number; attention: string | null; updatedAt: number; openSuggestions?: number;
}

const fmt = (n: number) => n.toLocaleString();
const padLinks = (l?: string[]) => [...(l ?? []), "", "", ""].slice(0, LINKS_MAX);

export default function PublisherMe() {
  const [saved, setSaved] = useState<SavedPublisher | null>(savedPublisher);
  const [fresh, setFresh] = useState(false);
  const [mine, setMine] = useState<Mine[] | null>(null);
  const [gone, setGone] = useState(false);

  const loadMine = () => api<{ items: Mine[] }>("/api/my-filters").then((r) => setMine(r.items)).catch(() => setMine([]));
  useEffect(() => {
    if (!saved) return;
    // Refresh the profile (it may have been changed elsewhere) and check the key still works.
    api<{ publisher: Publisher }>("/api/publishers/me")
      .then((r) => { const v = { ...saved, publisher: r.publisher }; savePublisher(v); setSaved(v); })
      .catch((e: ApiError) => { if (e.status === 401) setGone(true); });
    loadMine();
  }, [saved?.key]);

  if (!saved) return <Welcome onReady={(v, isNew) => { setSaved(v); setFresh(isNew); }} />;
  const p = saved.publisher;
  const update = (v: SavedPublisher) => { savePublisher(v); setSaved(v); };

  async function rotate() {
    if (!saved || !confirm("Make a new key? The old one stops working right away, everywhere (other browsers and the app too).")) return;
    const r = await api<{ key: string }>("/api/publishers/me/rotate", { method: "POST" });
    update({ ...saved, key: r.key, backedUp: false });
    setFresh(true);
  }
  function forget() {
    if (!saved || !confirm(saved.backedUp ? "Remove the key from this browser? You can bring it back with your backup." : "You haven't backed up this key. Without it you can't update or remove your filters. Remove it from this browser anyway?")) return;
    forgetPublisher();
    setSaved(null);
    setMine(null);
  }
  async function deleteProfile() {
    if (!saved || !confirm("Delete your publisher profile? All your filters are taken down and the key stops working. This can't be undone.")) return;
    await api("/api/publishers/me", { method: "DELETE" });
    forgetPublisher();
    setSaved(null);
    setMine(null);
  }
  async function removeFilter(f: Mine) {
    if (!confirm(`Remove "${f.name}" from the site? People who downloaded it keep their copy.`)) return;
    await api(`/api/filters/${f.id}`, { method: "DELETE" });
    loadMine();
  }

  return (
    <SiteShell active="/publish">
      <PageHeader
        kicker="Your publisher profile"
        title={<span className="flex flex-wrap items-center justify-center gap-x-5 gap-y-3"><PublisherAvatar avatar={p.avatar} seed={p.id} size={72} /><span>{p.displayName} <span className="text-tertiary">#{p.tag}</span></span></span>}
        lead={p.bio || "Add a few lines about you and your filters below. Players see them on your public page."}
        actions={<>
          <Button size="lg" iconLeading={Plus} href="/editor">Publish a filter</Button>
          <Button size="lg" color="secondary" iconTrailing={LinkExternal01} href={`/p/${p.id}`}>See your public page</Button>
        </>}
      >
        <PublisherLinks links={p.links} />
      </PageHeader>

      {gone && (
        <Section label="Key problem">
          <Panel tone="error" role="alert">
            <p className="text-md text-secondary">The key saved in this browser no longer works (it was replaced with a new one, or the profile was deleted). Remove it here and use your newest key.</p>
            <div><Button color="secondary" onClick={forget}>Remove the old key</Button></div>
          </Panel>
        </Section>
      )}
      {(fresh || !saved.backedUp) && !gone && (
        <Section label="Back up your key">
          <KeyBackup saved={saved} fresh onBackedUp={() => { setFresh(false); setSaved({ ...saved, backedUp: true }); }} />
        </Section>
      )}

      <Section title="At a glance" lead="Your numbers across everything you've published.">
        <Stats mine={mine} />
      </Section>

      <Section title="Your filters" lead="Everything you've published, with downloads and ratings." actions={<Button color="secondary" iconLeading={Plus} href="/editor">Make another</Button>}>
        <Panel>
          {!mine ? <Skeleton className="h-20" label="Loading your filters" /> : !mine.length ? (
            <EmptyPanel title="Nothing published yet" className="border-0 bg-transparent shadow-none" actions={<Button href="/editor">Open the editor</Button>}>
              <p>Make a filter in the editor, then press Publish. It shows here with its downloads and ratings.</p>
            </EmptyPanel>
          ) : (
            <ul className="flex flex-col divide-y divide-secondary">
              {mine.map((f) => (
                <li key={f.id} className="flex flex-wrap items-center justify-between gap-3 py-4 first:pt-0 last:pb-0">
                  <div className="flex min-w-0 flex-col gap-1">
                    <a className="font-display text-lg text-primary hover:text-brand-secondary" href={filterHref(f)}>{f.name}</a>
                    <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-tertiary">
                      <span>Version {f.version}</span>
                      <span className="tabular-nums">{fmt(f.downloads)} {f.downloads === 1 ? "download" : "downloads"}</span>
                      <RatingStars value={f.rating ?? null} count={f.ratingCount} size={14} />
                      <span>Updated {new Date(f.updatedAt * 1000).toLocaleDateString()}</span>
                      {f.status === "hidden" && <span className="text-warning-primary">Hidden by a moderator</span>}
                    </p>
                    {f.attention && <p className="text-md text-warning-primary">Needs your attention: {f.attention}</p>}
                    {!!f.openSuggestions && <p className="text-md text-brand-secondary"><a className="underline" href={`/f/${f.id}#updates`}>{f.openSuggestions} suggested update{f.openSuggestions === 1 ? "" : "s"} waiting for you</a></p>}
                  </div>
                  <div className="flex gap-2">
                    <Button size="md" color="secondary" iconLeading={Edit05} href={`/editor#update=${encodeURIComponent(f.id)}`}>Publish a new version</Button>
                    <Button size="md" color="tertiary" onClick={() => removeFilter(f)}>Remove</Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </Section>

      <Section title="Profile" lead="How you show up next to every filter you publish, and on your public page.">
        <ProfileForm saved={saved} onSaved={update} />
      </Section>

      <Section title="Your publisher key" lead="The private key that proves your filters are yours. Here's what to know about it.">
        <KeySteps />
        {!(fresh || !saved.backedUp) && <KeyBackup saved={saved} onBackedUp={() => setSaved({ ...saved, backedUp: true })} />}
      </Section>

      <Section last title="Key safety" lead="Replace the key if someone may have seen it, or take it off a shared computer.">
        <div className="grid gap-4 md:grid-cols-3">
          <Panel title="Make a new key">
            <p className="text-md text-secondary">The old key stops working at once, in every browser and in the app. Back up the new one straight away.</p>
            <div className="mt-auto"><Button color="secondary" onClick={rotate}>Make a new key</Button></div>
          </Panel>
          <Panel title="Remove it from this browser">
            <p className="text-md text-secondary">For a shared or borrowed computer. Your profile and filters stay; bring the key back later with your backup.</p>
            <div className="mt-auto"><Button color="secondary" onClick={forget}>Remove from this browser</Button></div>
          </Panel>
          <Panel title="Delete my profile" tone="error">
            <p className="text-md text-secondary">Takes down all your filters and retires the key for good. People who downloaded them keep their copies.</p>
            <div className="mt-auto"><Button color="primary-destructive" onClick={deleteProfile}>Delete my profile</Button></div>
          </Panel>
        </div>
      </Section>
    </SiteShell>
  );
}

/** Filters, downloads, average rating (weighted by ratings), suggestions waiting. */
function Stats({ mine }: { mine: Mine[] | null }) {
  const s = useMemo(() => {
    if (!mine) return null;
    const live = mine.filter((f) => f.status !== "removed");
    const rated = live.filter((f) => f.rating && f.ratingCount);
    const votes = rated.reduce((n, f) => n + (f.ratingCount ?? 0), 0);
    const avg = votes ? rated.reduce((n, f) => n + (f.rating ?? 0) * (f.ratingCount ?? 0), 0) / votes : null;
    return {
      filters: live.length,
      downloads: live.reduce((n, f) => n + f.downloads, 0),
      avg, votes,
      waiting: live.reduce((n, f) => n + (f.openSuggestions ?? 0), 0),
    };
  }, [mine]);
  if (!s) return <Skeleton className="h-24" label="Loading your numbers" />;
  return (
    <StatPlates items={[
      { label: "Filters", value: fmt(s.filters) },
      { label: "Downloads", value: fmt(s.downloads), hint: "Every download of every version" },
      { label: "Average rating", value: s.avg ? <span className="flex items-baseline gap-2">{s.avg.toFixed(1)}<span className="text-sm text-tertiary">from {fmt(s.votes)}</span></span> : <span className="text-tertiary">None yet</span> },
      { label: "Suggestions waiting", value: fmt(s.waiting), hint: "Updates other players suggested for your filters" },
    ]} />
  );
}

/** Name, avatar, bio and links, with a live preview of the public page's header. */
function ProfileForm({ saved, onSaved }: { saved: SavedPublisher; onSaved: (v: SavedPublisher) => void }) {
  const p = saved.publisher;
  const [name, setName] = useState(p.displayName);
  const [avatar, setAvatar] = useState(p.avatar);
  const [bio, setBio] = useState(p.bio ?? "");
  const [links, setLinks] = useState(padLinks(p.links));
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { setName(p.displayName); setAvatar(p.avatar); setBio(p.bio ?? ""); setLinks(padLinks(p.links)); }, [p.id, p.displayName, p.avatar, p.bio, (p.links ?? []).join("|")]);

  const cleanLinks = links.map((l) => l.trim()).filter(Boolean);
  const changed = name.trim() !== p.displayName || avatar !== p.avatar || bio.trim() !== (p.bio ?? "") || cleanLinks.join("|") !== (p.links ?? []).join("|");

  async function save() {
    setMsg(null);
    setBusy(true);
    try {
      const r = await api<{ publisher: Publisher }>("/api/publishers/me", { method: "PATCH", body: { displayName: name, avatar, bio, links: cleanLinks } });
      onSaved({ ...saved, publisher: r.publisher });
      setMsg({ ok: true, text: "Saved. Your filters and public page show it now." });
    } catch (e) {
      setMsg({ ok: false, text: (e as ApiError).message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <Panel align="start">
        <div className="max-w-sm"><Input label="Display name" value={name} onChange={setName} hint={`2 to 24 letters. The #${p.tag} after it is yours alone, so players can tell you apart from anyone with the same name.`} /></div>
        <div className="flex flex-col gap-2">
          <p className="text-sm font-medium text-secondary">Avatar: a class sigil, or a pattern made from your profile</p>
          <AvatarPicker value={avatar} seed={p.id} onChange={setAvatar} />
        </div>
        <TextArea label="About you" value={bio} onChange={setBio} rows={3} placeholder="What you play, what your filters are for, where to find you."
          hint={<span className={bio.length > BIO_MAX ? "text-error-primary" : undefined}>{bio.length} / {BIO_MAX} characters. Plain text.</span>} />
        <div className="flex flex-col gap-2">
          <p className="text-sm font-medium text-secondary">Links (up to {LINKS_MAX}): your stream, a build guide, a video channel</p>
          {links.map((l, i) => (
            <Input key={i} aria-label={`Link ${i + 1}`} value={l} placeholder={["twitch.tv/yourname", "youtube.com/@yourname", "a guide/poe2/build-guides/…"][i]}
              onChange={(v) => setLinks(links.map((x, j) => (j === i ? v : x)))} />
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button onClick={save} isLoading={busy} isDisabled={!changed || name.trim().length < 2 || bio.length > BIO_MAX}>Save profile</Button>
          {msg && <span role="status" className={msg.ok ? "text-md text-success-primary" : "text-md text-error-primary"}>{msg.text}</span>}
        </div>
      </Panel>
      <Panel title="How players see you" className="lg:sticky lg:top-24 lg:self-start">
        <div className="flex items-center gap-4">
          <PublisherAvatar avatar={avatar} seed={p.id} size={64} />
          <div className="min-w-0">
            <p className="truncate font-display text-xl text-primary">{name.trim() || p.displayName} <span className="text-tertiary">#{p.tag}</span></p>
            <p className="text-sm text-tertiary">Filter maker{p.createdAt ? ` since ${new Date(p.createdAt * 1000).toLocaleDateString()}` : ""}</p>
          </div>
        </div>
        <p className="text-md whitespace-pre-line text-secondary">{bio.trim() || <span className="text-quaternary">Your bio shows here.</span>}</p>
        <PublisherLinks links={cleanLinks.map((l) => (/^https?:\/\//i.test(l) ? l : `https://${l}`))} />
      </Panel>
    </div>
  );
}

/** No key in this browser yet: what a publisher profile is, then make one or bring a key. */
function Welcome({ onReady }: { onReady: (v: SavedPublisher, isNew: boolean) => void }) {
  return (
    <SiteShell active="/publish">
      <PageHeader kicker="No account needed" title="Become a publisher"
        lead="Share your filters with every PoE2 player. A publisher profile is a name, an avatar and a private key: no email, no password, nothing to sign up for." />
      <Section title="Make your profile" lead="Takes ten seconds. Already have a key from another browser or the app? Choose “Use a key I already have”.">
        <div className="grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <PublisherSetup onReady={onReady} />
          <Panel title="What you get">
            <ul className="flex list-disc flex-col gap-2 pl-5 text-md text-secondary marker:text-brand-secondary">
              <li>Your name and avatar on every filter you publish, linked to your own public page.</li>
              <li>Downloads, ratings and suggested updates for each filter, all in one place.</li>
              <li>A short bio and up to three links: your stream, a guide, a channel.</li>
              <li>A private key that lets only you update or remove your filters.</li>
            </ul>
          </Panel>
        </div>
      </Section>
      <Section title="How the publisher key works" lead="Four things to know before you start.">
        <KeySteps />
      </Section>
      <Section last title="Questions">
        <div className="flex flex-col gap-3">
          <Disclosure title="Why a key instead of an account?">
            <p>So you don't have to hand over an email or remember another password. The key does one job: it proves a filter is yours. The site keeps only a scrambled fingerprint of it, never the key itself.</p>
          </Disclosure>
          <Disclosure title="What if I lose my key?">
            <p>Your filters stay up and players can keep downloading them, but nobody can update or remove them any more, not even me. That's why the site asks you to download a backup file as soon as the profile is made.</p>
          </Disclosure>
          <Disclosure title="Can I use the same profile on my laptop and in the desktop app?">
            <p>Yes. Paste the key (or the whole backup file) into “Use a key I already have” on this page in any browser, or into the Publisher Key panel of the desktop app.</p>
          </Disclosure>
          <Disclosure title="Someone may have seen my key. What now?">
            <p>Open this page and choose “Make a new key”. The old key stops working everywhere at once. Then back up the new one.</p>
          </Disclosure>
        </div>
      </Section>
    </SiteShell>
  );
}
