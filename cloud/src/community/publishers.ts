/**
 * Publisher keys (master plan section 2, Phase A). No accounts, no passwords: publishing for the
 * first time makes a publisher (display name + avatar) and a long random key. The browser (and the
 * desktop app) keep the key; the server keeps only its hash. The key is what lets someone publish
 * new versions of, or remove, their own filters. Lose it and those rights are gone.
 */
import type { Auth } from "../db/sessions";
import { hashToken, randomToken } from "../crypto/tokens";
import { CLASS_NAMES } from "../shared/lists";
import { nowSec, type Deps, type Env } from "../types";
import { apiError, clientIp, json } from "../util/http";
import { log } from "../util/log";
import { RETIRED_LOOK } from "../filter/template";

export const KEY_PREFIX = "p2fk_";
const KEY_RE = /^p2fk_[A-Za-z0-9_-]{43}$/;
export const PUBLISHER_ID_RE = /^pub_[a-z0-9]{10}$/;
export const NAME_MIN = 2;
export const NAME_MAX = 24;
/**
 * New publishers per IP per day. Each one also needs the Turnstile robot check, so this only stops
 * bulk sign-ups; 10 leaves room for a household or a shared connection (dorms, mobile carriers).
 */
export const PUBLISHERS_PER_IP_DAY = 10;
export const BIO_MAX = 280;
export const LINKS_MAX = 3;
export const AVATARS = ["ident", ...CLASS_NAMES.filter((c) => c !== "Any").map((c) => `class:${c}`)];
const RESERVED = ["poe2filters", RETIRED_LOOK, "admin", "administrator", "moderator", "mod", "grindinggear", "ggg", "official", "support"];

export interface Publisher {
  id: string;
  displayName: string;
  tag: string;
  avatar: string;
  verified: boolean;
  createdAt: number;
  /** A few lines about them and their filters (plain text). */
  bio: string;
  /** Up to three https links: a stream, a build guide, a video channel. */
  links: string[];
}

type Row = { id: string; display_name: string; tag: string; avatar: string; verified: number; created_at: number; bio: string | null; links: string | null };
const parseLinks = (v: string | null): string[] => { try { const a = JSON.parse(v || "[]"); return Array.isArray(a) ? a.filter((x) => typeof x === "string") : []; } catch { return []; } };
const toPublisher = (r: Row): Publisher => ({ id: r.id, displayName: r.display_name, tag: r.tag, avatar: r.avatar, verified: !!r.verified, createdAt: r.created_at, bio: r.bio ?? "", links: parseLinks(r.links) });

/** A bio, cleaned: printable text and line breaks, at most BIO_MAX characters. */
export function cleanBio(raw: unknown): { bio: string } | { error: string } {
  const bio = String(raw ?? "").replace(/\r\n?/g, "\n").replace(/[^\P{C}\n]/gu, "").replace(/\n{3,}/g, "\n\n").trim();
  if (bio.length > BIO_MAX) return { error: `Keep the bio to ${BIO_MAX} characters` };
  return { bio };
}

/** Up to LINKS_MAX https links, each a real URL of at most 200 characters. */
export function cleanLinks(raw: unknown): { links: string[] } | { error: string } {
  if (!Array.isArray(raw)) return { error: "Links must be a list" };
  const links: string[] = [];
  for (const x of raw) {
    const v = String(x ?? "").trim();
    if (!v) continue;
    let u: URL;
    try { u = new URL(/^https?:\/\//i.test(v) ? v : `https://${v}`); } catch { return { error: `"${v.slice(0, 40)}" isn't a web address` }; }
    if (u.protocol !== "https:" || !u.hostname.includes(".") || u.username || u.password) return { error: `Links must be https web addresses` };
    if (u.href.length > 200) return { error: "Keep each link under 200 characters" };
    if (!links.includes(u.href)) links.push(u.href);
  }
  if (links.length > LINKS_MAX) return { error: `Up to ${LINKS_MAX} links` };
  return { links };
}

/** A display name, cleaned, or the reason it can't be used. */
export function cleanName(raw: unknown): { name: string } | { error: string } {
  const name = String(raw ?? "").replace(/[^\x20-\x7E]/g, "").replace(/\s+/g, " ").trim();
  if (name.length < NAME_MIN || name.length > NAME_MAX) return { error: `Pick a name of ${NAME_MIN} to ${NAME_MAX} letters` };
  if (/[#<>@]/.test(name)) return { error: "Names can't contain # < > or @" };
  if (!/[A-Za-z0-9]/.test(name)) return { error: "Use at least one letter or number" };
  const squashed = name.toLowerCase().replace(/[^a-z0-9]/g, "");
  if (RESERVED.some((r) => squashed === r || (r.length > 4 && squashed.includes(r)))) return { error: "That name is reserved. Pick another one." };
  return { name };
}

const randomId = (prefix: string, len: number, alphabet: string) => {
  const b = crypto.getRandomValues(new Uint8Array(len));
  return prefix + [...b].map((x) => alphabet[x % alphabet.length]).join("");
};

/** A request to a site running on this computer (wrangler dev): never real players, so no daily cap. */
export function isLoopback(req: Request): boolean {
  const host = new URL(req.url).hostname;
  const ip = clientIp(req);
  return ["localhost", "127.0.0.1", "[::1]"].includes(host) && ["local", "127.0.0.1", "::1"].includes(ip);
}

async function ipHash(env: Env, req: Request): Promise<string> {
  return (await hashToken(env, `ip:${clientIp(req)}`)).slice(0, 24);
}

/** Who rates or reports: the publisher or signed-in account, otherwise a hashed IP (no account needed). */
export async function raterOf(env: Env, req: Request, auth: Auth | null): Promise<string> {
  return auth ? auth.accountUuid : `ip:${await ipHash(env, req)}`;
}

/**
 * Cloudflare Turnstile. Checked only when the TURNSTILE_SECRET secret is set (it isn't in tests or
 * local dev). The site key (public) comes from the TURNSTILE_SITE_KEY var through /api/features.
 */
export async function turnstileOk(env: Env, req: Request, token: unknown): Promise<boolean> {
  if (!env.TURNSTILE_SECRET) return true;
  if (typeof token !== "string" || !token || token.length > 2048) return false;
  try {
    const r = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ secret: env.TURNSTILE_SECRET, response: token, remoteip: clientIp(req) }),
      signal: AbortSignal.timeout(10_000),
    });
    const out = (await r.json()) as { success?: boolean };
    return !!out.success;
  } catch {
    return false;
  }
}

/** The publisher for a request with an `X-Publisher-Key` header, or null. */
export async function publisherAuth(req: Request, env: Env, deps: Deps): Promise<Auth | null> {
  const key = req.headers.get("x-publisher-key");
  if (!key || !KEY_RE.test(key)) return null;
  const hash = await hashToken(env, key);
  const row = await env.DB.prepare("SELECT id, last_used_at FROM publishers WHERE key_hash = ?").bind(hash).first<{ id: string; last_used_at: number | null }>();
  if (!row) return null;
  const now = nowSec(deps);
  if (!row.last_used_at || now - row.last_used_at > 3600) await env.DB.prepare("UPDATE publishers SET last_used_at = ? WHERE id = ?").bind(now, row.id).run();
  return { accountUuid: row.id, kind: "publisher", rawToken: key };
}

export async function getPublisher(env: Env, id: string): Promise<Publisher | null> {
  const r = await env.DB.prepare("SELECT id, display_name, tag, avatar, verified, created_at, bio, links FROM publishers WHERE id = ? AND key_hash NOT LIKE 'deleted:%'").bind(id).first<Row>();
  return r ? toPublisher(r) : null;
}

/** POST /api/publishers {displayName, avatar, turnstile}: a new publisher and its key (shown once). */
export async function createPublisher(req: Request, env: Env, deps: Deps): Promise<Response> {
  const body = ((await req.json().catch(() => ({}))) ?? {}) as { displayName?: unknown; avatar?: unknown; turnstile?: unknown };
  const n = cleanName(body.displayName);
  if ("error" in n) return apiError(400, "bad_name", n.error);
  const avatar = AVATARS.includes(String(body.avatar)) ? String(body.avatar) : "ident";
  if (!(await turnstileOk(env, req, body.turnstile))) return apiError(403, "turnstile", "The robot check didn't pass. Try it again.");
  const now = nowSec(deps);
  const ip = await ipHash(env, req);
  const recent = await env.DB.prepare("SELECT COUNT(*) AS n FROM publishers WHERE created_ip = ? AND created_at > ?").bind(ip, now - 86400).first<{ n: number }>();
  if (!isLoopback(req) && (recent?.n ?? 0) >= PUBLISHERS_PER_IP_DAY) return apiError(429, "too_many", "Too many new publisher profiles from your connection today. Use the key you already made, or try tomorrow.");
  const id = randomId("pub_", 10, "abcdefghijklmnopqrstuvwxyz0123456789");
  const tag = randomId("", 4, "0123456789abcdef");
  const key = KEY_PREFIX + randomToken(32);
  await env.DB.batch([
    env.DB.prepare("INSERT INTO users (account_uuid, account_name, auto_update, status, signin_expires_at, created_at) VALUES (?, ?, 0, 'publisher', 0, ?)").bind(id, n.name, now),
    env.DB.prepare("INSERT INTO publishers (id, display_name, tag, avatar, key_hash, created_ip, created_at, last_used_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
      .bind(id, n.name, tag, avatar, await hashToken(env, key), ip, now, now),
  ]);
  log("publisher_created", { id });
  return json({ publisher: { id, displayName: n.name, tag, avatar, verified: false, createdAt: now, bio: "", links: [] }, key }, 201);
}

/** /api/publishers/me (publisher key): GET the profile, PATCH name/avatar, DELETE to drop the profile. */
export async function selfRoute(req: Request, env: Env, deps: Deps, auth: Auth): Promise<Response> {
  if (auth.kind !== "publisher") return apiError(400, "not_publisher", "This needs a publisher key");
  if (req.method === "GET") {
    const p = await getPublisher(env, auth.accountUuid);
    return p ? json({ publisher: p }) : apiError(404, "not_found", "Publisher not found");
  }
  if (req.method === "PATCH") {
    const body = ((await req.json().catch(() => ({}))) ?? {}) as { displayName?: unknown; avatar?: unknown; bio?: unknown; links?: unknown };
    const p = await getPublisher(env, auth.accountUuid);
    if (!p) return apiError(404, "not_found", "Publisher not found");
    let name = p.displayName;
    if (body.displayName !== undefined) {
      const n = cleanName(body.displayName);
      if ("error" in n) return apiError(400, "bad_name", n.error);
      name = n.name;
    }
    const avatar = body.avatar !== undefined && AVATARS.includes(String(body.avatar)) ? String(body.avatar) : p.avatar;
    let bio = p.bio;
    if (body.bio !== undefined) {
      const b = cleanBio(body.bio);
      if ("error" in b) return apiError(400, "bad_bio", b.error);
      bio = b.bio;
    }
    let links = p.links;
    if (body.links !== undefined) {
      const l = cleanLinks(body.links);
      if ("error" in l) return apiError(400, "bad_links", l.error);
      links = l.links;
    }
    await env.DB.batch([
      env.DB.prepare("UPDATE publishers SET display_name = ?, avatar = ?, bio = ?, links = ? WHERE id = ?").bind(name, avatar, bio, JSON.stringify(links), p.id),
      env.DB.prepare("UPDATE users SET account_name = ? WHERE account_uuid = ?").bind(name, p.id),
    ]);
    return json({ publisher: { ...p, displayName: name, avatar, bio, links } });
  }
  if (req.method === "DELETE") {
    // Their filters are taken down (not deleted: the changes feed and other people's forks keep working).
    const now = nowSec(deps);
    await env.DB.batch([
      env.DB.prepare("UPDATE filters SET status = 'removed', updated_at = ? WHERE owner_uuid = ? AND status != 'removed'").bind(now, auth.accountUuid),
      env.DB.prepare("UPDATE publishers SET key_hash = ? WHERE id = ?").bind(`deleted:${auth.accountUuid}`, auth.accountUuid),
    ]);
    log("publisher_deleted", { id: auth.accountUuid });
    return json({ deleted: true });
  }
  return apiError(405, "method", "Method not allowed");
}

/** POST /api/publishers/me/rotate: a new key; the old one stops working at once. */
export async function rotateKey(env: Env, auth: Auth): Promise<Response> {
  if (auth.kind !== "publisher") return apiError(400, "not_publisher", "This needs a publisher key");
  const key = KEY_PREFIX + randomToken(32);
  await env.DB.prepare("UPDATE publishers SET key_hash = ? WHERE id = ?").bind(await hashToken(env, key), auth.accountUuid).run();
  log("publisher_key_rotated", { id: auth.accountUuid });
  return json({ key });
}
