/**
 * Publisher profile pieces: avatar (class medallion or a generated pattern), "Name #tag",
 * Turnstile, the key backup box, and the make-or-import setup used on /publish and /publisher.
 */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Copy01, Download01, LinkExternal01 } from "@untitledui/icons";
import { CLASS_NAMES } from "@shared/lists";
import { CLASS_GLYPH } from "@shared/class-emblems";
import { Button } from "@/components/base/buttons/button";
import { Input } from "@/components/base/input/input";
import { api, ApiError, getFeatures } from "@/lib/api";
import { backupFile, keyFromText, linkLabel, publisherLabel, savePublisher, type Publisher, type SavedPublisher } from "@/lib/publisher";
import { cx } from "@/utils/cx";

export const AVATAR_CHOICES = ["ident", ...CLASS_NAMES.filter((c) => c !== "Any").map((c) => `class:${c}`)];

/** A small mirrored 5x5 pattern from the publisher id (like a GitHub identicon), in gold tones. */
function identCells(seed: string): { cells: boolean[]; hue: number } {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  const cells: boolean[] = [];
  for (let y = 0; y < 5; y++) for (let x = 0; x < 3; x++) cells[y * 5 + x] = cells[y * 5 + 4 - x] = ((h >>> (y * 3 + x)) & 1) === 1;
  return { cells, hue: 25 + (h % 30) };
}

export function PublisherAvatar({ avatar, seed, size = 40, className }: { avatar: string | null | undefined; seed: string; size?: number; className?: string }) {
  const cls = avatar?.startsWith("class:") ? avatar.slice(6) : null;
  if (cls && CLASS_GLYPH[cls]) {
    return (
      <span className={cx("medal shrink-0 cursor-default hover:transform-none", className)} style={{ width: size, height: size }} aria-hidden>
        <svg viewBox="0 0 100 100" width={size * 0.6} height={size * 0.6} className="medal-glyph">
          <path d={CLASS_GLYPH[cls]} fill="none" strokeLinejoin="round" strokeLinecap="round" />
        </svg>
      </span>
    );
  }
  const { cells, hue } = identCells(seed);
  return (
    <span className={cx("medal shrink-0 cursor-default hover:transform-none", className)} style={{ width: size, height: size }} aria-hidden>
      <svg viewBox="0 0 5 5" width={size * 0.5} height={size * 0.5} shapeRendering="crispEdges">
        {cells.map((on, i) => on && <rect key={i} x={i % 5} y={Math.floor(i / 5)} width="1" height="1" fill={`hsl(${hue} 60% 62%)`} />)}
      </svg>
    </span>
  );
}

/** A publisher's links as small plates: "Twitch", "YouTube", or the bare host for other sites. */
export function PublisherLinks({ links, className }: { links?: string[]; className?: string }) {
  if (!links?.length) return null;
  return (
    <ul className={cx("flex flex-wrap gap-2", className)} aria-label="Links">
      {links.map((l) => (
        <li key={l}>
          <a href={l} target="_blank" rel="nofollow ugc noopener noreferrer" title={l}
            className="p2-plate p2-plate-link inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm font-semibold text-secondary outline-focus-ring hover:text-primary focus-visible:outline-2">
            {linkLabel(l)}<LinkExternal01 className="size-3.5 text-tertiary" aria-hidden />
          </a>
        </li>
      ))}
    </ul>
  );
}

/** A row of numbers on plates: "12 filters", "3,410 downloads"... */
export function StatPlates({ items }: { items: { label: string; value: ReactNode; hint?: string }[] }) {
  return (
    <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
      {items.map((it) => (
        <div key={it.label} className="p2-plate p2-center flex flex-col gap-1 rounded-xl border px-4 py-3" title={it.hint}>
          <dt className="text-xs font-semibold tracking-wide text-tertiary uppercase">{it.label}</dt>
          <dd className="font-display text-display-xs text-primary tabular-nums">{it.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** The four things to know about the key, as numbered steps. */
export const KEY_STEPS: { title: string; text: ReactNode }[] = [
  { title: "What it is", text: <>A long private password, starting with <code className="font-mono text-sm">p2fk_</code>, that proves the filters are yours. It's the only way to publish new versions of them or remove them. There's no account, email or password besides it.</> },
  { title: "How you get one", text: <>Making a publisher profile creates it. The key appears once, right after you make the profile, and this browser keeps it. The site only stores a scrambled fingerprint of it, so nobody can look it up or send it to you again.</> },
  { title: "Back it up", text: <>Download the backup file (a small text file) or copy the key into a password manager. If this browser's data is cleared and you have no backup, your filters stay up but you can't change them any more.</> },
  { title: "Use it somewhere else", text: <>In another browser, open this page and choose "Use a key I already have", then paste the key or the whole backup file. In the desktop app, paste it into the Publisher Key panel; the app keeps it in your system keychain.</> },
];
export function KeySteps() {
  return (
    <ol className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
      {KEY_STEPS.map((s, i) => (
        <li key={s.title} className="p2-plate p2-center flex flex-col gap-2 rounded-xl border p-5">
          <span className="flex items-center gap-3">
            <span className="grid size-8 shrink-0 rotate-45 place-items-center border border-brand bg-primary" aria-hidden><b className="-rotate-45 font-display text-sm text-brand-secondary">{i + 1}</b></span>
            <h3 className="font-display text-lg text-primary">{s.title}</h3>
          </span>
          <p className="text-md text-secondary">{s.text}</p>
        </li>
      ))}
    </ol>
  );
}

/** "Ziggy #4f2a" with the avatar; links to the creator page when there's an id. */
export function PublisherName({ p, size = 28, link = true }: { p: { id?: string | null; displayName: string; tag?: string | null; avatar?: string | null; verified?: boolean }; size?: number; link?: boolean }) {
  const inner = (
    <>
      {p.tag && <PublisherAvatar avatar={p.avatar} seed={p.id ?? p.displayName} size={size} />}
      <span className="font-semibold text-secondary">{p.displayName}</span>
      {p.tag && <span className="text-tertiary">#{p.tag}</span>}
    </>
  );
  return p.id && link
    ? <a className="inline-flex items-center gap-1.5 align-middle hover:underline" href={`/p/${p.id}`}>{inner}</a>
    : <span className="inline-flex items-center gap-1.5 align-middle">{inner}</span>;
}

declare global {
  interface Window {
    turnstile?: { render: (el: HTMLElement, o: Record<string, unknown>) => string; reset: (id?: string) => void; remove: (id: string) => void };
  }
}
let turnstileScript: Promise<void> | null = null;
function loadTurnstile(): Promise<void> {
  turnstileScript ??= new Promise((ok, fail) => {
    const s = document.createElement("script");
    s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    s.async = true;
    s.onload = () => ok();
    s.onerror = () => fail(new Error("turnstile"));
    document.head.appendChild(s);
  });
  return turnstileScript;
}

/** Cloudflare's robot check. Renders nothing when the site has no Turnstile key. */
export function Turnstile({ onToken, resetSignal = 0 }: { onToken: (t: string | null) => void; resetSignal?: number }) {
  const el = useRef<HTMLDivElement>(null);
  const [siteKey, setSiteKey] = useState<string | null | undefined>(undefined);
  useEffect(() => { getFeatures().then((f) => setSiteKey(f.turnstileSiteKey)); }, []);
  useEffect(() => {
    if (!siteKey || !el.current) return;
    let id: string | undefined;
    let gone = false;
    onToken(null);
    loadTurnstile().then(() => {
      if (gone || !el.current || !window.turnstile) return;
      id = window.turnstile.render(el.current, { sitekey: siteKey, theme: "dark", callback: (t: string) => onToken(t), "expired-callback": () => onToken(null), "error-callback": () => onToken(null) });
    }).catch(() => onToken(null));
    return () => { gone = true; if (id && window.turnstile) window.turnstile.remove(id); };
  }, [siteKey, resetSignal]);
  return siteKey ? <div ref={el} /> : null;
}
/** True when the page doesn't need a token, or has one. */
export const turnstileReady = async (token: string | null) => !!token || !(await getFeatures()).turnstileSiteKey;

/** The key, with copy and download. Says plainly what losing it means. */
export function KeyBackup({ saved, onBackedUp, fresh }: { saved: SavedPublisher; onBackedUp?: () => void; fresh?: boolean }) {
  const [show, setShow] = useState(!!fresh);
  const [msg, setMsg] = useState<string | null>(null);
  const done = () => { savePublisher({ ...saved, backedUp: true }); onBackedUp?.(); };
  const download = () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([backupFile(saved)], { type: "text/plain" }));
    a.download = `poe2filters-publisher-key-${saved.publisher.displayName.replace(/[^\w-]+/g, "_")}.txt`;
    a.click();
    URL.revokeObjectURL(a.href);
    done();
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(saved.key); setMsg("Copied"); done(); } catch { setMsg("Couldn't copy: select the key and copy it yourself"); setShow(true); }
  };
  return (
    <div className={cx("p2-plate flex flex-col gap-3 rounded-xl border bg-secondary p-5", fresh && "border-brand!")}>
      <h3 className="font-display text-lg text-primary">{fresh ? "Back up your publisher key now" : "Your key in this browser"}</h3>
      <p className="text-md text-secondary">
        This key is the only way to publish new versions of your filters or remove them. It's saved in this browser.
        <b className="text-primary"> If you lose it, nobody can give it back</b>, not even me, because I don't keep a copy. Keep it private: anyone with it can change your filters.
      </p>
      <code className="block overflow-x-auto rounded-md bg-primary px-3 py-2 font-mono text-sm text-primary select-all" aria-label="Publisher key">
        {show ? saved.key : `${saved.key.slice(0, 9)}${"•".repeat(24)}`}
      </code>
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" iconLeading={Download01} onClick={download}>Download backup file</Button>
        <Button size="sm" color="secondary" iconLeading={Copy01} onClick={copy}>Copy key</Button>
        <Button size="sm" color="tertiary" onClick={() => setShow(!show)}>{show ? "Hide" : "Show"}</Button>
        {msg && <span role="status" className="text-sm text-tertiary">{msg}</span>}
      </div>
      <p className="text-sm text-tertiary">Another browser: open poe2filters.com/publisher, choose "Use a key I already have" and paste it (or the whole backup file). The desktop app: paste it into its Publisher Key panel.</p>
    </div>
  );
}

export function AvatarPicker({ value, seed, onChange }: { value: string; seed: string; onChange: (v: string) => void }) {
  return (
    <div role="radiogroup" aria-label="Avatar" className="flex flex-wrap gap-2">
      {AVATAR_CHOICES.map((a) => (
        <button key={a} type="button" role="radio" aria-checked={value === a} title={a === "ident" ? "Pattern made from your profile" : a.slice(6)} onClick={() => onChange(a)}
          className={cx("rounded-full outline-focus-ring focus-visible:outline-2", value === a && "ring-2 ring-[var(--p2-brand-300)]")}>
          <PublisherAvatar avatar={a} seed={seed} size={44} className={value === a ? "on" : undefined} />
        </button>
      ))}
    </div>
  );
}

/** Make a publisher profile, or bring in a key made earlier. Calls onReady with the saved key. */
export function PublisherSetup({ onReady }: { onReady: (v: SavedPublisher, fresh: boolean) => void }) {
  const [mode, setMode] = useState<"make" | "import">("make");
  const [name, setName] = useState("");
  const [avatar, setAvatar] = useState("ident");
  const [token, setToken] = useState<string | null>(null);
  const [reset, setReset] = useState(0);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [pasted, setPasted] = useState("");

  async function make() {
    setErr(null);
    if (!(await turnstileReady(token))) { setErr("Finish the robot check first."); return; }
    setBusy(true);
    try {
      const r = await api<{ publisher: Publisher; key: string }>("/api/publishers", { method: "POST", body: { displayName: name, avatar, turnstile: token }, key: null });
      const v = { key: r.key, publisher: r.publisher, backedUp: false };
      savePublisher(v);
      onReady(v, true);
    } catch (e) {
      setErr((e as ApiError).message);
      setReset((n) => n + 1);
    } finally {
      setBusy(false);
    }
  }
  async function bring() {
    setErr(null);
    const key = keyFromText(pasted);
    if (!key) { setErr("That doesn't look like a publisher key. It starts with p2fk_."); return; }
    setBusy(true);
    try {
      const r = await api<{ publisher: Publisher }>("/api/publishers/me", { key });
      const v = { key, publisher: r.publisher, backedUp: true };
      savePublisher(v);
      onReady(v, false);
    } catch (e) {
      setErr((e as ApiError).status === 401 ? "That key doesn't work. It may have been replaced with a new one." : (e as ApiError).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-4 rounded-xl border border-brand bg-secondary p-5">
      <div className="flex flex-wrap gap-2" role="tablist">
        <Button size="md" color={mode === "make" ? "primary" : "secondary"} onClick={() => setMode("make")}>Make a publisher profile</Button>
        <Button size="md" color={mode === "import" ? "primary" : "secondary"} onClick={() => setMode("import")}>Use a key I already have</Button>
      </div>
      {mode === "make" ? (
        <>
          <p className="text-md text-secondary">No account, no email, no password. Pick a name and an avatar, and you get a private key that lets you update your filters later.</p>
          <Input label="Display name" value={name} onChange={setName} placeholder="Ziggy" hint={`Shown on your filters with a short tag, like ${name.trim() || "Ziggy"} #4f2a. 2 to 24 letters.`} isRequired />
          <div className="flex flex-col gap-2">
            <p className="text-sm font-medium text-secondary">Avatar</p>
            <AvatarPicker value={avatar} seed={name || "new"} onChange={setAvatar} />
          </div>
          <Turnstile onToken={setToken} resetSignal={reset} />
          <div><Button isLoading={busy} isDisabled={name.trim().length < 2} onClick={make}>Make my profile</Button></div>
        </>
      ) : (
        <>
          <p className="text-md text-secondary">Paste your key, or the whole backup file you downloaded.</p>
          <Input label="Publisher key" value={pasted} onChange={setPasted} placeholder="p2fk_…" />
          <div><Button isLoading={busy} isDisabled={!pasted.trim()} onClick={bring}>Use this key</Button></div>
        </>
      )}
      {err && <p role="alert" className="text-md text-error-primary">{err}</p>}
    </div>
  );
}

export { publisherLabel };
