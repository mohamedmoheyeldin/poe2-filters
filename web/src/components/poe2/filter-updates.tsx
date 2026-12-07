/**
 * The "Updates" part of a filter page: who can update it, contributors, suggested versions waiting
 * for the creator, and the version history (who changed what), with restore and block for the creator.
 */
import { useState } from "react";
import type { DiffLine } from "@shared/manifest";
import { Badge } from "@/components/base/badges/badges";
import { Button } from "@/components/base/buttons/button";
import { TextArea } from "@/components/base/textarea/textarea";
import { DiffView } from "@/components/poe2/community";
import { PublisherName } from "@/components/poe2/publisher";
import { POLICY_TEXT, UpdatePolicyChoice, type UpdatePolicy } from "@/components/poe2/update-policy";
import { Panel, Section } from "@/components/site-shell";
import { api, ApiError } from "@/lib/api";

export interface Person { id: string | null; displayName: string; tag: string | null; avatar: string | null; verified?: boolean }
export interface UpdatesPart {
  id: string;
  version: string;
  owned: boolean;
  source?: string;
  updatePolicy: UpdatePolicy;
  canUpdate: "owner" | "direct" | "suggest" | null;
  canUpdateWhy: string | null;
  blockedFromUpdating: boolean;
  latestBy: Person | null;
  versions: { version: string; changelog: string; created_at: number; how: string; by: Person | null; changes: DiffLine[]; restoredFrom: string | null; restorable: boolean }[];
  contributors: (Person & { versions: number; lastAt: number })[];
  suggestions: { id: string; by: Person | null; mine: boolean; onVersion: string; changes: DiffLine[]; note: string; status: string; version: string | null; reply: string; createdAt: number; decidedAt: number | null }[];
  blocked: (Person | null)[];
}

const day = (s: number) => new Date(s * 1000).toLocaleDateString();
const HOW: Record<string, string> = { community: "Community update", suggestion: "Accepted suggestion", restore: "Restored", rebase: "Site update" };

function Who({ p, fallback = "poe2filters.com" }: { p: Person | null; fallback?: string }) {
  return p ? <PublisherName p={p} size={20} /> : <span className="text-secondary">{fallback}</span>;
}

/** The headline line: who can update it, in plain words. */
export const policyLine = (p: UpdatePolicy) => POLICY_TEXT[p]?.short ?? POLICY_TEXT.owner.short;

export function FilterUpdates({ f, onChange }: { f: UpdatesPart; onChange: () => void }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ tone: "ok" | "error"; text: string } | null>(
    typeof location !== "undefined" && new URLSearchParams(location.search).get("suggested") === "1"
      ? { tone: "ok", text: "Your suggestion was sent. It's listed below and goes live if the creator accepts it." }
      : null,
  );
  const [policy, setPolicy] = useState<UpdatePolicy>(f.updatePolicy);
  const [declining, setDeclining] = useState<string | null>(null);
  const [reply, setReply] = useState("");
  const [showAll, setShowAll] = useState(false);

  async function run(key: string, fn: () => Promise<unknown>, ok: string) {
    setBusy(key);
    try {
      await fn();
      setMsg({ tone: "ok", text: ok });
      onChange();
    } catch (e) {
      setMsg({ tone: "error", text: (e as ApiError).message });
    } finally {
      setBusy(null);
    }
  }
  const block = (who: string, blocked: boolean) =>
    run(`block-${who}`, () => api(`/api/filters/${f.id}/blocks`, { method: "POST", body: { who, blocked } }), blocked ? "Blocked. They can't update or suggest on this filter any more." : "Unblocked.");

  const open = f.suggestions.filter((s) => s.status === "open");
  const decided = f.suggestions.filter((s) => s.status !== "open");
  const versions = showAll ? f.versions : f.versions.slice(0, 8);
  const community = f.source === "community" || f.source === undefined;

  return (
    <Section last id="updates" title="Updates" lead="Who can update this filter, what players suggested, and every version with who made it.">
      {msg && <Panel tone={msg.tone === "ok" ? undefined : "error"} role="status"><p className="text-md text-secondary">{msg.text}</p></Panel>}

      <Panel title="Who can update it">
        {f.owned && community ? (
          <>
            <UpdatePolicyChoice value={policy} onChange={setPolicy} />
            <div>
              <Button size="md" color="secondary" isDisabled={policy === f.updatePolicy} isLoading={busy === "policy"}
                onClick={() => run("policy", () => api(`/api/filters/${f.id}/settings`, { method: "PATCH", body: { updatePolicy: policy } }), "Saved.")}>
                Save
              </Button>
            </div>
          </>
        ) : (
          <>
            <p className="text-md text-secondary">{policyLine(f.updatePolicy)}.</p>
            {f.canUpdate === "direct" && <p className="text-md text-tertiary">You can update it: open it in the editor, change it, and publish. Your version goes live straight away and shows your name below.</p>}
            {f.canUpdate === "suggest" && <p className="text-md text-tertiary">{f.canUpdateWhy === "new_profile" ? "Your publisher profile is new, so your first day's updates go to the creator as suggestions." : "You can suggest an update: open it in the editor, change it, and send it. The creator decides."}</p>}
            {f.blockedFromUpdating && <p className="text-md text-tertiary">The creator has stopped you from updating this filter.</p>}
            {(f.canUpdate === "direct" || f.canUpdate === "suggest") && (
              <div><Button size="md" href={`/editor#update=${f.id}`}>{f.canUpdate === "direct" ? "Update this filter" : "Suggest an update"}</Button></div>
            )}
          </>
        )}
      </Panel>

      {(f.contributors.length > 0 || f.updatePolicy !== "owner") && (
        <Panel title="Contributors">
          {f.contributors.length === 0 ? (
            <p className="text-md text-tertiary">No other player has updated it yet.</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {f.contributors.map((c) => (
                <li key={c.id ?? c.displayName} className="flex flex-wrap items-center gap-3 text-md">
                  <PublisherName p={c} size={24} />
                  <span className="text-tertiary">{c.versions} version{c.versions === 1 ? "" : "s"} · last {day(c.lastAt)}</span>
                  {f.owned && c.id && <Button size="sm" color="tertiary" isLoading={busy === `block-${c.id}`} onClick={() => confirm(`Stop ${c.displayName} from updating this filter?`) && block(c.id!, true)}>Block</Button>}
                </li>
              ))}
            </ul>
          )}
        </Panel>
      )}

      {(open.length > 0 || decided.length > 0) && (
        <Panel title={open.length ? `Suggested updates (${open.length} waiting)` : "Suggested updates"}>
          <ul className="flex flex-col gap-4">
            {[...open, ...decided].map((s) => (
              <li key={s.id} className="flex flex-col gap-2 rounded-lg p-3 ring-1 ring-secondary">
                <div className="flex flex-wrap items-center gap-2 text-md">
                  <Who p={s.by} fallback="A player" />
                  <span className="text-tertiary">· {day(s.createdAt)} · made on version {s.onVersion}</span>
                  {s.status === "open" && <Badge color="warning">Waiting for the creator</Badge>}
                  {s.status === "accepted" && <Badge color="success">Accepted as {s.version}</Badge>}
                  {s.status === "declined" && <Badge color="gray">Declined</Badge>}
                  {s.status === "withdrawn" && <Badge color="gray">Withdrawn</Badge>}
                </div>
                {s.note && <p className="text-md text-secondary">{s.note}</p>}
                {s.status === "declined" && s.reply && <p className="text-md text-tertiary">Creator: {s.reply}</p>}
                {s.status === "open" && <DiffView lines={s.changes} base={`version ${s.onVersion}`} limit={6} />}
                {s.status === "open" && (
                  <div className="flex flex-wrap items-center gap-2">
                    <Button size="sm" color="secondary" href={`/api/filters/${f.id}/suggestions/${s.id}/text`}>See the file</Button>
                    {f.owned && (
                      <>
                        <Button size="sm" isLoading={busy === `accept-${s.id}`} onClick={() => run(`accept-${s.id}`, () => api(`/api/filters/${f.id}/suggestions/${s.id}`, { method: "POST", body: { action: "accept" } }), "Accepted. It's the newest version now, credited to the player who suggested it.")}>Accept</Button>
                        <Button size="sm" color="secondary" onClick={() => { setDeclining(s.id); setReply(""); }}>Decline</Button>
                        {s.by?.id && <Button size="sm" color="tertiary" onClick={() => confirm(`Stop ${s.by!.displayName} from updating this filter? Their waiting suggestions are declined.`) && block(s.by!.id!, true)}>Block player</Button>}
                      </>
                    )}
                    {s.mine && <Button size="sm" color="tertiary" isLoading={busy === `withdraw-${s.id}`} onClick={() => run(`withdraw-${s.id}`, () => api(`/api/filters/${f.id}/suggestions/${s.id}`, { method: "POST", body: { action: "withdraw" } }), "Withdrawn.")}>Withdraw</Button>}
                  </div>
                )}
                {declining === s.id && (
                  <div className="flex flex-col gap-2">
                    <TextArea label="Tell them why (optional)" value={reply} onChange={setReply} rows={2} maxLength={300} />
                    <div className="flex gap-2">
                      <Button size="sm" isLoading={busy === `decline-${s.id}`} onClick={() => run(`decline-${s.id}`, () => api(`/api/filters/${f.id}/suggestions/${s.id}`, { method: "POST", body: { action: "decline", reply } }), "Declined.").then(() => setDeclining(null))}>Decline suggestion</Button>
                      <Button size="sm" color="secondary" onClick={() => setDeclining(null)}>Cancel</Button>
                    </div>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </Panel>
      )}

      <Panel title="Version history">
        <ol className="flex flex-col gap-3">
          {versions.map((v) => (
            <li key={v.version} className="flex flex-col gap-1 text-md">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-primary">{v.version}</span>
                {v.version === f.version && <Badge color="brand">Current</Badge>}
                {HOW[v.how] && <Badge color="gray">{HOW[v.how]}{v.restoredFrom ? ` ${v.restoredFrom}` : ""}</Badge>}
                <span className="text-tertiary">· {day(v.created_at)} · by</span>
                <Who p={v.by} />
              </div>
              {v.changelog && <p className="text-secondary">{v.changelog}</p>}
              {v.changes.length > 0 && <details className="text-tertiary"><summary className="cursor-pointer">What changed</summary><DiffView lines={v.changes} limit={10} /></details>}
              <div className="flex flex-wrap gap-2">
                {v.restorable && (
                  <Button size="sm" color="secondary" isLoading={busy === `restore-${v.version}`}
                    onClick={() => confirm(`Bring back version ${v.version}? It becomes a new version; nothing is deleted.`) && run(`restore-${v.version}`, () => api(`/api/filters/${f.id}/restore`, { method: "POST", body: { version: v.version } }), `Version ${v.version} is back, as a new version.`)}>
                    Restore this version
                  </Button>
                )}
                {!f.owned && (v.how === "community" || v.how === "suggestion") && (
                  <Button size="sm" color="tertiary" isLoading={busy === `report-${v.version}`}
                    onClick={() => confirm(`Report version ${v.version} as vandalism? The site's moderators will look at it.`) && run(`report-${v.version}`, () => api(`/api/filters/${f.id}/report`, { method: "POST", body: { reason: "vandalism", version: v.version } }), "Thanks. The report is in the review queue.")}>
                    Report this version
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ol>
        {f.versions.length > 8 && <div><Button size="sm" color="tertiary" onClick={() => setShowAll(!showAll)}>{showAll ? "Show fewer" : `Show all ${f.versions.length} versions`}</Button></div>}
      </Panel>

      {f.owned && f.blocked.length > 0 && (
        <Panel title="Blocked players">
          <ul className="flex flex-col gap-2">
            {f.blocked.filter(Boolean).map((p) => (
              <li key={p!.id ?? p!.displayName} className="flex items-center gap-3"><PublisherName p={p!} size={20} />{p!.id && <Button size="sm" color="tertiary" onClick={() => block(p!.id!, false)}>Unblock</Button>}</li>
            ))}
          </ul>
        </Panel>
      )}
    </Section>
  );
}
