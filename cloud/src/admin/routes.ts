/**
 * Admin API (/api/admin/*). Behind Cloudflare Access once it's set up (admin/access.ts); until
 * then only testers named in ADMIN_TESTERS, with their tester pass (cookie from /beta). Changes
 * must come from this site (Origin check). Sources, their import history,
 * the reports queue and a few numbers.
 */
import { GAVE_UP_NOTE, retryUnbuilt, unbuiltFilters, type UnbuiltRow } from "../community/unbuilt";
import { releaseCheck } from "../sync/scheduler";
import { nowSec, type Deps, type Env } from "../types";
import { checkPass, passFromRequest } from "../util/beta";
import { apiError, json, publicOrigin } from "../util/http";
import { log } from "../util/log";
import { listClientErrors } from "../ops/client-errors";
import { importUrlSource, type Source } from "./sources";
import { accessEmail, accessOn } from "./access";

/**
 * Who the admin is. With Cloudflare Access set up (ACCESS_TEAM_DOMAIN + ACCESS_AUD) only its
 * verified login counts; before that, a tester pass named in ADMIN_TESTERS.
 */
export async function adminName(req: Request, env: Env): Promise<string | null> {
  if (accessOn(env)) return accessEmail(req, env);
  const name = await checkPass(env, passFromRequest(req, new URL(req.url)));
  if (!name) return null;
  const admins = (env.ADMIN_TESTERS || "").split(",").map((s) => s.trim()).filter(Boolean);
  return admins.includes(name) ? name : null;
}

const TEXT = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

function sourceFields(b: Record<string, unknown>, partial: boolean): { fields: Record<string, string | number>; error?: string } {
  const f: Record<string, string | number> = {};
  for (const [k, max] of [["name", 80], ["author", 60], ["variants", 200], ["license", 200], ["credit", 300], ["permission", 400]] as const) {
    if (k in b) f[k] = TEXT(b[k], max);
  }
  if ("location" in b) {
    const loc = TEXT(b.location, 400);
    try {
      const u = new URL(loc);
      if (u.protocol !== "https:") return { fields: f, error: "Use an https:// address" };
    } catch {
      return { fields: f, error: "The address isn't a valid URL" };
    }
    f.location = loc;
  }
  if ("interval_hours" in b) f.interval_hours = Math.min(24, Math.max(1, Math.round(Number(b.interval_hours) || 1)));
  if ("allow_forks" in b) f.allow_forks = b.allow_forks ? 1 : 0;
  if ("status" in b) {
    if (b.status !== "active" && b.status !== "paused") return { fields: f, error: "Status is active or paused" };
    f.status = b.status;
  }
  if (!partial) {
    for (const k of ["name", "author", "location", "credit", "permission"]) if (!f[k]) return { fields: f, error: `“${k}” is required` };
  }
  return { fields: f };
}

export async function handleAdmin(req: Request, url: URL, env: Env, deps: Deps): Promise<Response> {
  const name = await adminName(req, env);
  if (!name) return apiError(403, "not_admin", "Admins only. Unlock with your tester code at /beta?next=/admin first.");
  if (req.method !== "GET") {
    const origin = req.headers.get("origin");
    if (!origin || origin.replace(/\/$/, "") !== publicOrigin(env, req)) return apiError(403, "origin", "Changes must come from this site");
  }
  let body: Record<string, unknown> = {};
  if (req.method === "POST" || req.method === "PATCH") body = ((await req.json().catch(() => ({}))) ?? {}) as Record<string, unknown>;
  const path = url.pathname.slice("/api/admin".length);
  const route = `${req.method} ${path.replace(/^\/sources\/[\w-]+/, "/sources/:id").replace(/^\/reports\/\d+/, "/reports/:id").replace(/^\/filters\/flt_[a-z0-9]{6,40}$/, "/filters/:id")}`;
  const id = /^\/(?:sources|reports|filters)\/([\w-]+)/.exec(path)?.[1] ?? "";
  const now = nowSec(deps);

  switch (route) {
    case "GET /overview": {
      const n = async (sql: string, ...args: unknown[]) => (await env.DB.prepare(sql).bind(...args).first<{ n: number }>())?.n ?? 0;
      const day = Math.floor(now / 86400);
      const unbuilt = await unbuiltFilters(env);
      const gaveUp = await env.DB.prepare("SELECT id, name, status, base_version FROM filters WHERE status = 'attention' AND attention = ? ORDER BY id LIMIT 200")
        .bind(GAVE_UP_NOTE)
        .all<UnbuiltRow>();
      return json({
        // Filters not rebuilt for NeverSink's latest release yet, and ones the cron gave up on.
        unbuilt: [...gaveUp.results.map((r) => ({ ...r, gaveUp: true })), ...unbuilt.rows.map((r) => ({ ...r, gaveUp: false }))].slice(0, 200),
        admin: name,
        stats: {
          filters: await n("SELECT COUNT(*) AS n FROM filters WHERE status != 'removed'"),
          attention: await n("SELECT COUNT(*) AS n FROM filters WHERE status = 'attention'"),
          unbuilt: unbuilt.rows.length,
          versions: await n("SELECT COUNT(*) AS n FROM filter_versions"),
          downloads_today: await n("SELECT COUNT(*) AS n FROM download_days WHERE day = ?", day),
          ratings: await n("SELECT COUNT(*) AS n FROM ratings"),
          open_reports: await n("SELECT COUNT(*) AS n FROM reports WHERE status = 'open'"),
          publishers: await n("SELECT COUNT(*) AS n FROM publishers"),
          hidden: await n("SELECT COUNT(*) AS n FROM filters WHERE status = 'hidden'"),
          accounts: await n("SELECT COUNT(*) AS n FROM users WHERE status NOT IN ('publisher', 'listed')"),
        },
        sources: (await env.DB.prepare("SELECT * FROM sources ORDER BY created_at").all<Source>()).results,
      });
    }
    // Errors players hit in their browser (ops/client-errors.ts).
    case "GET /client-errors":
      return listClientErrors(env);
    case "DELETE /client-errors": {
      await env.DB.prepare("DELETE FROM client_errors").run();
      log("admin_client_errors_cleared", { admin: name });
      return json({ cleared: true });
    }
    case "POST /sources": {
      const { fields, error } = sourceFields({ ...body, status: "active" }, false);
      if (error) return apiError(400, "invalid", error);
      const sid = `src_${crypto.randomUUID().replace(/-/g, "").slice(0, 10)}`;
      await env.DB.prepare(
        `INSERT INTO sources (id, name, author, type, location, variants, interval_hours, license, credit, permission, allow_forks, status, created_at)
         VALUES (?, ?, ?, 'url', ?, ?, ?, ?, ?, ?, ?, 'active', ?)`,
      )
        .bind(sid, fields.name, fields.author, fields.location, fields.variants ?? "", fields.interval_hours ?? 4, fields.license ?? "", fields.credit, fields.permission, fields.allow_forks ?? 1, now)
        .run();
      log("admin_source_added", { admin: name, source: sid });
      return json({ id: sid }, 201);
    }
    case "PATCH /sources/:id": {
      const { fields, error } = sourceFields(body, true);
      if (error) return apiError(400, "invalid", error);
      if (id === "neversink") delete fields.location; // fixed by NEVERSINK_REPO
      const keys = Object.keys(fields);
      if (!keys.length) return apiError(400, "invalid", "Nothing to change");
      const r = await env.DB.prepare(`UPDATE sources SET ${keys.map((k) => `${k} = ?`).join(", ")} WHERE id = ?`).bind(...keys.map((k) => fields[k]), id).run();
      if (!r.meta.changes) return apiError(404, "not_found", "No such source");
      log("admin_source_changed", { admin: name, source: id, fields: keys.join(",") });
      return json({ ok: true });
    }
    case "DELETE /sources/:id": {
      if (id === "neversink") return apiError(400, "invalid", "The NeverSink source can be paused, not deleted");
      await env.DB.batch([env.DB.prepare("DELETE FROM sources WHERE id = ?").bind(id), env.DB.prepare("DELETE FROM source_imports WHERE source_id = ?").bind(id)]);
      log("admin_source_deleted", { admin: name, source: id });
      return json({ ok: true });
    }
    case "POST /sources/:id/run": {
      const s = await env.DB.prepare("SELECT * FROM sources WHERE id = ?").bind(id).first<Source>();
      if (!s) return apiError(404, "not_found", "No such source");
      if (s.id === "neversink") {
        const run = releaseCheck(env, deps, true).catch((e) => log("admin_run_failed", { error: String(e) }));
        if (deps.waitUntil) deps.waitUntil(run);
        else await run;
        return json({ result: "started" });
      }
      return json({ result: await importUrlSource(env, deps, s) });
    }
    case "POST /rebuild": {
      const queued = await retryUnbuilt(env);
      log("admin_rebuild", { admin: name, queued });
      return json({ queued });
    }
    case "GET /sources/:id/imports":
      return json({
        imports: (await env.DB.prepare("SELECT at, result, version, detail FROM source_imports WHERE source_id = ? ORDER BY at DESC LIMIT 50").bind(id).all()).results,
      });
    case "GET /reports": {
      const status = ["open", "dismissed", "actioned"].includes(url.searchParams.get("status") || "") ? url.searchParams.get("status") : "open";
      return json({
        reports: (
          await env.DB.prepare(
            `SELECT r.id, r.filter_id, r.reason, r.note, r.status, r.created_at, f.name AS filter_name, f.status AS filter_status,
                    (SELECT COUNT(*) FROM reports x WHERE x.filter_id = r.filter_id AND x.status = 'open') AS open_for_filter
             FROM reports r LEFT JOIN filters f ON f.id = r.filter_id WHERE r.status = ? ORDER BY r.created_at DESC LIMIT 100`,
          )
            .bind(status)
            .all()
        ).results,
      });
    }
    case "GET /filters": {
      // Moderation list: newest first, or only hidden ones; search by name or author.
      const where = [url.searchParams.get("status") === "hidden" ? "f.status = 'hidden'" : "f.status IN ('live', 'attention', 'hidden')", "f.source != 'neversink'"];
      const args: unknown[] = [];
      const q = (url.searchParams.get("q") ?? "").trim().slice(0, 60).replace(/[%_]/g, "");
      if (q) { where.push("(f.name LIKE ? OR u.account_name LIKE ? OR f.id = ?)"); args.push(`%${q}%`, `%${q}%`, q); }
      return json({
        filters: (await env.DB.prepare(
          `SELECT f.id, f.name, f.status, f.version, f.downloads, f.created_at, f.updated_at, u.account_name AS author, p.tag AS author_tag,
                  (SELECT COUNT(*) FROM reports x WHERE x.filter_id = f.id AND x.status = 'open') AS open_reports
           FROM filters f JOIN users u ON u.account_uuid = f.owner_uuid LEFT JOIN publishers p ON p.id = f.owner_uuid
           WHERE ${where.join(" AND ")} ORDER BY f.updated_at DESC LIMIT 100`,
        ).bind(...args).all()).results,
      });
    }
    case "POST /filters/:id": {
      // Hide (off every list and page, reversible) or show again.
      const status = body.status;
      if (status !== "hidden" && status !== "live") return apiError(400, "invalid", "Status is hidden or live");
      const r = await env.DB.prepare("UPDATE filters SET status = ? WHERE id = ? AND status IN ('live', 'attention', 'hidden')").bind(status, id).run();
      if (!r.meta.changes) return apiError(404, "not_found", "No such filter (or it was removed by its author)");
      log("admin_filter_status", { admin: name, filter: id, status });
      return json({ ok: true });
    }
    case "POST /reports/:id": {
      const action = body.action;
      const r = await env.DB.prepare("SELECT filter_id FROM reports WHERE id = ?").bind(Number(id)).first<{ filter_id: string }>();
      if (!r) return apiError(404, "not_found", "No such report");
      if (action === "dismiss") {
        await env.DB.prepare("UPDATE reports SET status = 'dismissed' WHERE id = ?").bind(Number(id)).run();
      } else if (action === "remove") {
        // Take the filter down and close every open report about it.
        await env.DB.batch([
          env.DB.prepare("UPDATE filters SET status = 'removed' WHERE id = ?").bind(r.filter_id),
          env.DB.prepare("UPDATE reports SET status = 'actioned' WHERE filter_id = ? AND status = 'open'").bind(r.filter_id),
        ]);
      } else if (action === "hide") {
        await env.DB.batch([
          env.DB.prepare("UPDATE filters SET status = 'hidden' WHERE id = ? AND status IN ('live', 'attention')").bind(r.filter_id),
          env.DB.prepare("UPDATE reports SET status = 'actioned' WHERE filter_id = ? AND status = 'open'").bind(r.filter_id),
        ]);
      } else return apiError(400, "invalid", "Action is dismiss, hide or remove");
      log("admin_report", { admin: name, report: id, action: String(action) });
      return json({ ok: true });
    }
  }
  return apiError(404, "not_found", "Not found");
}

