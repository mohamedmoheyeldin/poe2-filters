import { handleApi } from "./routes/api";
import { handleOAuth } from "./routes/oauth";
import { runQueueBatch } from "./sync/job";
import { runScheduled } from "./sync/scheduler";
import { realDeps, type Deps, type Env, type SyncMessage } from "./types";
import { apiError, withSecurityHeaders } from "./util/http";
import { log } from "./util/log";

/** Every request: API and OAuth routes, otherwise the static website. */
export async function handleFetch(req: Request, env: Env, deps: Deps): Promise<Response> {
  const path = new URL(req.url).pathname;
  let res: Response;
  try {
    if (path.startsWith("/api/")) res = await handleApi(req, env, deps);
    else if (path.startsWith("/oauth/")) res = await handleOAuth(req, env, deps);
    else res = await env.ASSETS.fetch(req);
  } catch (e) {
    log("request_failed", { path, error: String(e) });
    res = apiError(500, "internal", "Something went wrong");
  }
  return withSecurityHeaders(res);
}

export default {
  fetch(req, env, _ctx) {
    return handleFetch(req, env, realDeps());
  },
  async scheduled(controller, env, _ctx) {
    await runScheduled(controller.cron, env, realDeps());
  },
  async queue(batch, env, _ctx) {
    await runQueueBatch(batch, env, realDeps());
  },
} satisfies ExportedHandler<Env, SyncMessage>;
