/**
 * /publisher: your publisher profile in this browser. Make one or bring in a key; rename, change
 * the avatar, back up or replace the key, list and remove your filters, forget the key here.
 */
import { useEffect, useState } from "react";
import { Button } from "@/components/base/buttons/button";
import { Input } from "@/components/base/input/input";
import { AVATAR_CHOICES, KeyBackup, PublisherAvatar, PublisherSetup } from "@/components/poe2/publisher";
import { PageHeader, Panel, Section, SiteShell } from "@/components/site-shell";
import { EmptyPanel, Skeleton } from "@/components/poe2/states";
import { api, ApiError, filterHref } from "@/lib/api";
import { forgetPublisher, publisherLabel, savedPublisher, savePublisher, type Publisher, type SavedPublisher } from "@/lib/publisher";
import { cx } from "@/utils/cx";

interface Mine { id: string; slug: string; name: string; version: string; status: string; downloads: number; attention: string | null; updatedAt: number; openSuggestions?: number }

export default function PublisherMe() {
  const [saved, setSaved] = useState<SavedPublisher | null>(savedPublisher);
  const [fresh, setFresh] = useState(false);
  const [name, setName] = useState(saved?.publisher.displayName ?? "");
  const [avatar, setAvatar] = useState(saved?.publisher.avatar ?? "ident");
  const [msg, setMsg] = useState<string | null>(null);
  const [mine, setMine] = useState<Mine[] | null>(null);
  const [gone, setGone] = useState(false);

  const loadMine = () => api<{ items: Mine[] }>("/api/my-filters").then((r) => setMine(r.items)).catch(() => setMine([]));
  useEffect(() => {
    if (!saved) return;
    // Refresh the profile (the name may have been changed elsewhere) and check the key still works.
    api<{ publisher: Publisher }>("/api/publishers/me")
      .then((r) => { const v = { ...saved, publisher: r.publisher }; savePublisher(v); setSaved(v); })
      .catch((e: ApiError) => { if (e.status === 401) setGone(true); });
    loadMine();
  }, [saved?.key]);

  async function saveProfile() {
    if (!saved) return;
    setMsg(null);
    try {
      const r = await api<{ publisher: Publisher }>("/api/publishers/me", { method: "PATCH", body: { displayName: name, avatar } });
      const v = { ...saved, publisher: r.publisher };
      savePublisher(v);
      setSaved(v);
      setMsg("Saved. Your filters show the new name now.");
    } catch (e) {
      setMsg((e as ApiError).message);
    }
  }
  async function rotate() {
    if (!saved || !confirm("Make a new key? The old one stops working right away, everywhere (other browsers and the app too).")) return;
    const r = await api<{ key: string }>("/api/publishers/me/rotate", { method: "POST" });
    const v = { ...saved, key: r.key, backedUp: false };
    savePublisher(v);
    setSaved(v);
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
      <PageHeader kicker="No account needed" title="Your publisher profile" lead="How your name shows on the filters you publish, and the key that lets you update them." />
      {!saved ? (
        <Section last title="Get started" lead="Make a profile, or bring in a key you made in another browser or the app.">
          <PublisherSetup onReady={(v, isNew) => { setSaved(v); setFresh(isNew); setName(v.publisher.displayName); setAvatar(v.publisher.avatar); }} />
        </Section>
      ) : (
        <>
          {gone && (
            <Section label="Key problem">
              <Panel tone="error" role="alert">
                <p className="text-md text-secondary">The key saved in this browser no longer works (it was replaced with a new one, or the profile was deleted). Remove it here and use your newest key.</p>
              </Panel>
            </Section>
          )}
          <Section title="Your name and avatar" lead="Shown next to every filter you publish.">
            <Panel>
              <div className="flex items-center gap-4">
                <PublisherAvatar avatar={saved.publisher.avatar} seed={saved.publisher.id} size={64} />
                <div>
                  <h3 className="font-display text-lg text-primary">{publisherLabel(saved.publisher)}</h3>
                  <a className="text-md text-brand-secondary underline" href={`/p/${saved.publisher.id}`}>Your public page</a>
                </div>
              </div>
              <p className="text-md text-tertiary">Names aren't reserved: the tag after # is yours alone, so players can tell you apart from someone with the same name.</p>
              <div className="max-w-sm"><Input label="Display name" value={name} onChange={setName} /></div>
              <div role="radiogroup" aria-label="Avatar" className="flex flex-wrap gap-2">
                {AVATAR_CHOICES.map((a) => (
                  <button key={a} type="button" role="radio" aria-checked={avatar === a} title={a === "ident" ? "Pattern made from your profile" : a.slice(6)} onClick={() => setAvatar(a)}
                    className={cx("rounded-full outline-focus-ring focus-visible:outline-2", avatar === a && "ring-2 ring-[#e8c27a]")}>
                    <PublisherAvatar avatar={a} seed={saved.publisher.id} size={44} className={avatar === a ? "on" : undefined} />
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-3">
                <Button onClick={saveProfile} isDisabled={name.trim() === saved.publisher.displayName && avatar === saved.publisher.avatar}>Save</Button>
                {msg && <span role="status" className="text-md text-secondary">{msg}</span>}
              </div>
            </Panel>
          </Section>

          <Section title="Your key" lead="The only way to update or remove your filters. Keep a copy somewhere safe.">
            <KeyBackup saved={saved} fresh={fresh || !saved.backedUp} onBackedUp={() => { setFresh(false); setSaved({ ...saved, backedUp: true }); }} />
            <Panel title="Key safety">
              <p className="text-md text-secondary">If someone else may have seen your key, make a new one. The old key stops working at once.</p>
              <div className="flex flex-wrap gap-2">
                <Button color="secondary" onClick={rotate}>Make a new key</Button>
                <Button color="secondary" onClick={forget}>Remove the key from this browser</Button>
                <Button color="primary-destructive" onClick={deleteProfile}>Delete my profile</Button>
              </div>
            </Panel>
          </Section>

          <Section last title="Your filters" lead="Everything you've published, with its downloads." actions={<Button color="secondary" href="/editor">Make another</Button>}>
            <Panel>
              {!mine ? <Skeleton className="h-20" label="Loading your filters" /> : !mine.length ? (
                <EmptyPanel title="Nothing published yet" className="border-0 bg-transparent shadow-none" actions={<Button href="/editor">Open the editor</Button>}>
                  <p>Make a filter in the editor, then press Publish. It will show here with its downloads.</p>
                </EmptyPanel>
              ) : (
                <ul className="flex flex-col divide-y divide-secondary">
                  {mine.map((f) => (
                    <li key={f.id} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                      <div>
                        <a className="font-display text-lg text-primary hover:text-brand-secondary" href={filterHref(f)}>{f.name}</a>
                        <p className="text-sm text-tertiary">Version {f.version} · {f.downloads} downloads{f.status === "hidden" ? " · hidden by a moderator" : ""}</p>
                        {f.attention && <p className="text-md text-warning-primary">Needs your attention: {f.attention}</p>}
                        {!!f.openSuggestions && <p className="text-md text-brand-secondary"><a className="underline" href={`/f/${f.id}#updates`}>{f.openSuggestions} suggested update{f.openSuggestions === 1 ? "" : "s"} waiting for you</a></p>}
                      </div>
                      <Button size="md" color="secondary" onClick={() => removeFilter(f)}>Remove</Button>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          </Section>
        </>
      )}
    </SiteShell>
  );
}
