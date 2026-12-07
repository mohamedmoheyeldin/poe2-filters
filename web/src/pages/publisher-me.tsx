/**
 * /publisher: your publisher profile in this browser. Make one or bring in a key; rename, change
 * the avatar, back up or replace the key, list and remove your filters, forget the key here.
 */
import { useEffect, useState } from "react";
import { Button } from "@/components/base/buttons/button";
import { Input } from "@/components/base/input/input";
import { AVATAR_CHOICES, KeyBackup, PublisherAvatar, PublisherSetup } from "@/components/poe2/publisher";
import { PageHeader, SiteShell } from "@/components/site-shell";
import { api, ApiError, filterHref } from "@/lib/api";
import { forgetPublisher, publisherLabel, savedPublisher, savePublisher, type Publisher, type SavedPublisher } from "@/lib/publisher";
import { cx } from "@/utils/cx";

interface Mine { id: string; slug: string; name: string; version: string; status: string; downloads: number; attention: string | null; updatedAt: number }

const box = "flex flex-col gap-4 rounded-xl border border-secondary bg-secondary p-5";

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
      <div className="flex w-full flex-col gap-6 px-4 py-8 md:px-8">
        <PageHeader title="Your publisher profile" lead="How your name shows on the filters you publish, and the key that lets you update them. No account needed." />
        {!saved ? (
          <PublisherSetup onReady={(v, isNew) => { setSaved(v); setFresh(isNew); setName(v.publisher.displayName); setAvatar(v.publisher.avatar); }} />
        ) : (
          <>
            {gone && (
              <div role="alert" className="rounded-xl border border-error bg-secondary p-4 text-sm text-secondary">
                The key saved in this browser no longer works (it was replaced with a new one, or the profile was deleted). Remove it here and use your newest key.
              </div>
            )}
            <section className={box}>
              <div className="flex items-center gap-4">
                <PublisherAvatar avatar={saved.publisher.avatar} seed={saved.publisher.id} size={64} />
                <div>
                  <p className="font-display text-xl text-primary">{publisherLabel(saved.publisher)}</p>
                  <a className="text-sm text-brand-secondary underline" href={`/p/${saved.publisher.id}`}>Your public page</a>
                </div>
              </div>
              <p className="text-sm text-tertiary">Names aren't reserved: the tag after # is yours alone, so players can tell you apart from someone with the same name.</p>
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
                {msg && <span role="status" className="text-sm text-secondary">{msg}</span>}
              </div>
            </section>

            <KeyBackup saved={saved} fresh={fresh || !saved.backedUp} onBackedUp={() => { setFresh(false); setSaved({ ...saved, backedUp: true }); }} />

            <section className={box}>
              <h2 className="text-lg font-semibold text-primary">Your filters</h2>
              {!mine ? <p className="text-sm text-tertiary">Loading…</p> : !mine.length ? (
                <p className="text-sm text-tertiary">Nothing published yet. <a className="underline" href="/editor">Make a filter in the editor</a>, then press Publish.</p>
              ) : mine.map((f) => (
                <div key={f.id} className="flex flex-wrap items-center justify-between gap-3 border-t border-secondary pt-3">
                  <div>
                    <a className="font-medium text-brand-secondary underline" href={filterHref(f)}>{f.name}</a>
                    <span className="text-sm text-tertiary"> · version {f.version} · {f.downloads} downloads{f.status === "hidden" ? " · hidden by a moderator" : ""}</span>
                    {f.attention && <p className="text-sm text-warning-primary">Needs your attention: {f.attention}</p>}
                  </div>
                  <Button size="sm" color="secondary" onClick={() => removeFilter(f)}>Remove</Button>
                </div>
              ))}
            </section>

            <section className={box}>
              <h2 className="text-lg font-semibold text-primary">Key safety</h2>
              <p className="text-sm text-secondary">If someone else may have seen your key, make a new one. The old key stops working at once.</p>
              <div className="flex flex-wrap gap-2">
                <Button color="secondary" onClick={rotate}>Make a new key</Button>
                <Button color="secondary" onClick={forget}>Remove the key from this browser</Button>
                <Button color="primary-destructive" onClick={deleteProfile}>Delete my profile</Button>
              </div>
            </section>
          </>
        )}
      </div>
    </SiteShell>
  );
}
