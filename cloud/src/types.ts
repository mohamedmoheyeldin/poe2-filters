/** Bindings, variables and secrets of the Worker. */
export interface Env {
  DB: D1Database;
  FILTERS: R2Bucket;
  /** Public, read-only copies of a few API answers, served on DATA_ORIGIN without the Worker (publicdata.ts). */
  PUBLIC_DATA?: R2Bucket;
  SYNC_QUEUE: Queue<QueueMessage>;
  ASSETS: Fetcher;
  /** This Worker version: its deploy time is the website's "last updated" (wrangler version_metadata). */
  CF_VERSION_METADATA?: { id: string; tag: string; timestamp: string };
  API_LIMITER: RateLimit;
  /** Tester-code attempts: a few per minute per IP. */
  BETA_LIMITER: RateLimit;

  APP_NAME: string;
  APP_VERSION: string;
  PUBLIC_ORIGIN: string;
  /** The public data bucket's address (e.g. https://data.poe2filters.com); empty until it's connected. */
  DATA_ORIGIN?: string;
  GGG_CLIENT_ID: string;
  GGG_CONTACT: string;
  /** Tests only: stands in for a new version of the site's own rules (shared/catalog.ts). */
  OWN_BASE_REV?: string;
  GGG_MIN_GAP_MS: string;
  ACCOUNT_FILTER_CAP_DEFAULT: string;
  TOKEN_KEY_CURRENT: string;
  /** "on" = demo mode: practice sign-in + simulated GGG API (staging only). */
  GGG_DEMO?: string;
  /** "on" (default if missing) = private beta: testers only. "off" = open to everyone. */
  BETA_GATE?: string;
  /** Hours between trade-price updates (prices/ninja.ts); 24 when unset. */
  PRICE_UPDATE_HOURS?: string;
  /** Other hosts of this Worker (e.g. a misspelled domain) that redirect to PUBLIC_ORIGIN. */
  ALIAS_HOSTS?: string;

  // Optional overrides (e.g. a mock server on staging). Defaults are the real services.
  GGG_API_BASE?: string;
  GGG_OAUTH_BASE?: string;
  GITHUB_API_BASE?: string;
  GITHUB_RAW_BASE?: string;

  // Secrets (wrangler secret put ...). Never logged, never sent to clients.
  GGG_CLIENT_SECRET?: string;
  TOKEN_KEY_V1?: string;
  TOKEN_KEY_V2?: string;
  SESSION_PEPPER?: string;
  GITHUB_TOKEN?: string;
  /** A GitHub token that can only write issues in this repository: reports from /report become issues (src/reports.ts). Unset = reports are emailed or just stored. */
  REPORTS_GITHUB_TOKEN?: string;
  /** Cloudflare Access for the admin panel: team domain (https://<team>.cloudflareaccess.com) and the application's AUD tag. Both set = Access required. */
  ACCESS_TEAM_DOMAIN?: string;
  ACCESS_AUD?: string;
  /** Optional: only these emails (comma-separated) may use the admin panel through Access. */
  ACCESS_ADMINS?: string;
  /** Cloudflare Turnstile secret. Unused since publishing was retired (docs/RETIRED-PUBLISHING.md). */
  TURNSTILE_SECRET?: string;
  /** Turnstile site key (public, a var). Sent to pages through /api/features. */
  TURNSTILE_SITE_KEY?: string;
  /** Filter files downloaded per Worker invocation (default 40; the free plan allows 50 subrequests). */
  RELEASE_FILES_PER_RUN?: string;
  /** Private beta testers: "name:<sha256 of code>,..." (made by `npm run tester-code`). */
  BETA_TESTERS?: string;
  /** Testers (names from BETA_TESTERS) who may use the admin panel: "name1,name2". */
  ADMIN_TESTERS?: string;
  /**
   * pathofexile.com sign-in and account sync (GGG OAuth, demo sign-in): "on" or off (default).
   * Parked until GGG approves API access: off closes /oauth and /demo and hides every way in.
   */
  FEATURE_POE_SYNC?: string;
  /**
   * Free-plan usage alerts (src/ops/usage.ts, docs/USAGE-ALERTS.md). All four set = on.
   * ALERT_EMAIL: send_email binding. The rest are secrets: the Cloudflare account ID, an API token
   * with Account Analytics: Read, and the verified Email Routing address the alerts go to.
   */
  ALERT_EMAIL?: SendEmail;
  CF_ACCOUNT_ID?: string;
  CF_ANALYTICS_TOKEN?: string;
  ALERT_EMAIL_TO?: string;
}

/** Things that differ between production and tests: network, clock, waiting. */
export interface Deps {
  fetch: (input: string | Request, init?: RequestInit) => Promise<Response>;
  /** Current time in milliseconds. */
  now: () => number;
  sleep: (ms: number) => Promise<void>;
  /** Keep the Worker alive for background work after the response (ctx.waitUntil). */
  waitUntil?: (p: Promise<unknown>) => void;
}

export const realDeps = (): Deps => ({
  fetch: (input, init) => fetch(input, init),
  now: () => Date.now(),
  sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
});

export type SyncReason = "release" | "selection" | "sync_now" | "retry" | "settings";

/** Continue downloading a version of the rules (split up to stay under the subrequest limit). */
export interface ReleasePartMessage {
  kind: "release_part";
  sha: string;
}

/** Look up when each filter file last changed (for the "Updated" tags). */
export interface FileDatesMessage {
  kind: "file_dates";
}

/**
 * Re-apply one listed filter's recipe to a new version of the rules. The queue does it in two
 * steps, so each stays well inside the Workers CPU limit: "build" applies the recipe and stages
 * the text in R2, "finish" fingerprints and publishes it. No step means "build".
 */
export interface RebaseMessage {
  kind: "rebase";
  filter_id: string;
  step?: "build" | "finish";
}

/** After new trade prices: check one strictness's tiers and rebuild its filters if they moved (prices/ninja.ts). */
export interface PriceTiersMessage {
  kind: "price_tiers";
  level: number;
}

export type QueueMessage = SyncMessage | ReleasePartMessage | FileDatesMessage | RebaseMessage | MirrorMessage | PriceTiersMessage;

/** Copy public API answers into the public data bucket (publicdata.ts). */
export interface MirrorMessage { kind: "mirror"; part: "api" | "bases" | "texts" }
export const isMirror = (m: QueueMessage): m is MirrorMessage => (m as MirrorMessage).kind === "mirror";

export const isReleasePart = (m: QueueMessage): m is ReleasePartMessage =>
  (m as ReleasePartMessage).kind === "release_part";
export const isFileDates = (m: QueueMessage): m is FileDatesMessage => (m as FileDatesMessage).kind === "file_dates";
export const isRebase = (m: QueueMessage): m is RebaseMessage => (m as RebaseMessage).kind === "rebase";
export const isPriceTiers = (m: QueueMessage): m is PriceTiersMessage => (m as PriceTiersMessage).kind === "price_tiers";
export const isSync = (m: QueueMessage): m is SyncMessage => !("kind" in m);

export interface SyncMessage {
  account_uuid: string;
  reason: SyncReason;
}

export const nowSec = (deps: Deps) => Math.floor(deps.now() / 1000);
