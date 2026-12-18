/**
 * /download/<kind>: the newest desktop app straight from this site. The Worker looks up the
 * latest GitHub release of the app and streams the file back with a download header, so the
 * player never sees a redirect to GitHub. The release lookup is cached for 10 minutes.
 */
import { getMeta, setMeta } from "../db/meta";
import { nowSec, type Deps, type Env } from "../types";
import { apiError, clientIp } from "../util/http";
import { log } from "../util/log";

export const APP_REPO = "mohamedmoheyeldin/poe2filters.com";
const CACHE_S = 600;

/** Which release file each download link serves (matched by the end of its name). */
export const KINDS: Record<string, { suffix: RegExp; type: string }> = {
  windows: { suffix: /_x64-setup\.exe$/, type: "application/vnd.microsoft.portable-executable" },
  "windows-msi": { suffix: /_x64_en-US\.msi$/, type: "application/x-msi" },
  "linux-appimage": { suffix: /_amd64\.AppImage$/, type: "application/octet-stream" },
  "linux-deb": { suffix: /_amd64\.deb$/, type: "application/vnd.debian.binary-package" },
  "linux-rpm": { suffix: /\.x86_64\.rpm$/, type: "application/x-rpm" },
  mac: { suffix: /_universal\.dmg$/, type: "application/x-apple-diskimage" },
};

interface Asset {
  name: string;
  size: number;
  url: string;
}

type Release = { tag: string; publishedAt?: string; assets: Asset[] };

/** The newest desktop app release (cached 10 minutes), or null when GitHub can't be reached. */
export async function latestAssets(env: Env, deps: Deps): Promise<Release | null> {
  const cached = await getMeta(env, "app_release");
  if (cached) {
    const c = JSON.parse(cached) as Release & { at: number };
    if (nowSec(deps) - c.at < CACHE_S) return c;
  }
  const res = await deps.fetch(`https://api.github.com/repos/${APP_REPO}/releases/latest`, {
    headers: {
      "user-agent": `${env.APP_NAME.replace(/[^\w .-]/g, "")}/${env.APP_VERSION}`,
      accept: "application/vnd.github+json",
      ...(env.GITHUB_TOKEN ? { authorization: `Bearer ${env.GITHUB_TOKEN}` } : {}),
    },
  });
  if (!res.ok) {
    log("app_release_failed", { status: res.status });
    return cached ? (JSON.parse(cached) as Release) : null;
  }
  const r = (await res.json()) as { tag_name: string; published_at?: string; assets: { name: string; size: number; browser_download_url: string }[] };
  const out = { at: nowSec(deps), tag: r.tag_name, publishedAt: r.published_at, assets: r.assets.map((a) => ({ name: a.name, size: a.size, url: a.browser_download_url })) };
  await setMeta(env, "app_release", JSON.stringify(out));
  return out;
}

export async function handleDownload(req: Request, env: Env, deps: Deps): Promise<Response> {
  const url = new URL(req.url);
  if (!(await env.API_LIMITER.limit({ key: `dl:${clientIp(req)}` })).success) {
    return apiError(429, "rate_limited", "Too many downloads. Try again in a minute.", { "retry-after": "60" });
  }
  // ?count=1: the page downloads the file straight from GitHub and only tells the Worker, so the
  // download still works when the Worker can't answer (the free plan's daily limit is used up).
  const counted = url.pathname.slice("/download/".length);
  if (url.searchParams.get("count") === "1" && KINDS[counted]) {
    log("app_download", { kind: counted, direct: true });
    return new Response(null, { status: 204, headers: { "cache-control": "no-store" } });
  }
  const rel = await latestAssets(env, deps);
  if (!rel) return apiError(503, "unavailable", "The download isn't available right now. Try again in a minute.");

  // /download/info: what's available (for the home page's download buttons).
  if (url.pathname === "/download/info") {
    const files: Record<string, { name: string; size: number; url: string }> = {};
    for (const [kind, k] of Object.entries(KINDS)) {
      const a = rel.assets.find((x) => k.suffix.test(x.name));
      if (a) files[kind] = { name: a.name, size: a.size, url: a.url };
    }
    return new Response(JSON.stringify({ version: rel.tag.replace(/^v/, ""), publishedAt: rel.publishedAt ?? null, files }), {
      headers: { "content-type": "application/json", "cache-control": "public, max-age=300" },
    });
  }

  const kind = url.pathname.slice("/download/".length);
  const k = KINDS[kind];
  const asset = k && rel.assets.find((x) => k.suffix.test(x.name));
  if (!asset) return apiError(404, "not_found", "No download for that system yet.");

  const file = await deps.fetch(asset.url, { redirect: "follow", headers: { "user-agent": "poe2filters.com" } });
  if (!file.ok || !file.body) {
    log("app_download_failed", { status: file.status, kind });
    return apiError(502, "unavailable", "The download failed. Try again in a minute.");
  }
  log("app_download", { kind, version: rel.tag });
  const name = asset.name.replace(/[^\w.\-]/g, "_");
  return new Response(file.body, {
    headers: {
      "content-type": k.type,
      "content-disposition": `attachment; filename="${name}"`,
      ...(file.headers.get("content-length") ? { "content-length": file.headers.get("content-length")! } : {}),
      "cache-control": "no-store",
    },
  });
}

/**
 * /api/updates: when the website and the desktop app last changed, for the footer on every page.
 * The website's date is this Worker version's deploy time; the app's is its newest release.
 */
export async function updatesInfo(env: Env, deps: Deps): Promise<Response> {
  const rel = await latestAssets(env, deps).catch(() => null);
  const ts = env.CF_VERSION_METADATA?.timestamp;
  return new Response(JSON.stringify({
    site: ts ? { updatedAt: ts } : null,
    app: rel ? { version: rel.tag.replace(/^v/, ""), publishedAt: rel.publishedAt ?? null, url: `https://github.com/${APP_REPO}/releases/tag/${rel.tag}` } : null,
  }), { headers: { "content-type": "application/json", "cache-control": "public, max-age=300" } });
}
