/**
 * In-memory GGG: OAuth (code + PKCE, rotating refresh tokens) and the item-filter API.
 * Behaves like the documented API where it matters: no delete, partial updates,
 * {error:{code}} bodies, Retry-After on 429, refresh tokens that die once used.
 * `force()` makes the next matching call return a chosen status.
 */
export interface Clock {
  now: number; // ms
}

export interface MockFilter {
  id: string;
  filter_name: string;
  realm: string;
  description: string;
  version: string;
  type: string;
  public: boolean;
  filter: string;
}

interface Forced {
  match: (method: string, path: string) => boolean;
  status: number;
  headers?: Record<string, string>;
  body?: unknown;
  times: number;
}

export interface Call {
  method: string;
  path: string;
  status: number;
  ua: string;
  at: number;
}

const b64url = (bytes: ArrayBuffer) =>
  btoa(String.fromCodePoint(...new Uint8Array(bytes))).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");

export class MockGgg {
  readonly clientId = "testclient";
  readonly clientSecret = "test-client-secret-value";
  accounts = new Map<string, { name: string; filters: Map<string, MockFilter> }>();
  access = new Map<string, { uuid: string; expiresAt: number }>();
  refresh = new Map<string, { uuid: string }>();
  codes = new Map<string, { uuid: string; challenge: string; redirectUri: string; at: number }>();
  calls: Call[] = [];
  forced: Forced[] = [];
  respond202 = false;
  validationValid = true;
  accessLifetimeS = 28 * 24 * 3600;
  rateLimitHeaders: Record<string, string> = {};
  private seq = 0;

  constructor(private clock: Clock) {}

  addAccount(uuid: string, name: string): void {
    this.accounts.set(uuid, { name, filters: new Map() });
  }

  /** A filter the user made themselves (or one left from an earlier connection). */
  addFilter(uuid: string, name: string): string {
    const id = `f${++this.seq}`;
    this.accounts.get(uuid)!.filters.set(id, {
      id, filter_name: name, realm: "poe2", description: "", version: "", type: "Normal", public: false, filter: "user filter",
    });
    return id;
  }

  /** Simulate the user approving the app on pathofexile.com. Returns the code GGG would redirect with. */
  approve(uuid: string, authorizeUrl: string): { code: string; state: string; redirectUri: string } {
    const u = new URL(authorizeUrl);
    const code = `code-${++this.seq}-${crypto.randomUUID()}`;
    const redirectUri = u.searchParams.get("redirect_uri")!;
    this.codes.set(code, { uuid, challenge: u.searchParams.get("code_challenge")!, redirectUri, at: this.clock.now });
    return { code, state: u.searchParams.get("state")!, redirectUri };
  }

  force(status: number, opts: { method?: string; path?: RegExp; headers?: Record<string, string>; body?: unknown; times?: number } = {}): void {
    this.forced.push({
      match: (m, p) => (!opts.method || opts.method === m) && (!opts.path || opts.path.test(p)),
      status,
      headers: opts.headers,
      body: opts.body ?? { error: { code: status === 429 ? 3 : status, message: "forced" } },
      times: opts.times ?? 1,
    });
  }

  filters(uuid: string): MockFilter[] {
    return [...this.accounts.get(uuid)!.filters.values()];
  }

  apiCalls(): Call[] {
    return this.calls.filter((c) => !c.path.startsWith("/oauth/"));
  }

  private issue(uuid: string) {
    const access = `acc-${crypto.randomUUID()}`;
    const refresh = `ref-${crypto.randomUUID()}`;
    this.access.set(access, { uuid, expiresAt: this.clock.now + this.accessLifetimeS * 1000 });
    this.refresh.set(refresh, { uuid });
    return { access_token: access, expires_in: this.accessLifetimeS, token_type: "bearer", scope: "account:profile account:item_filter", refresh_token: refresh };
  }

  private reply(method: string, path: string, ua: string, status: number, body: unknown, headers: Record<string, string> = {}): Response {
    this.calls.push({ method, path, status, ua, at: this.clock.now });
    return new Response(body === null ? null : JSON.stringify(body), {
      status,
      headers: { "content-type": "application/json", ...this.rateLimitHeaders, ...headers },
    });
  }

  async handle(req: Request): Promise<Response> {
    const url = new URL(req.url);
    const method = req.method;
    const path = url.pathname;
    const ua = req.headers.get("user-agent") || "";

    const f = this.forced.find((x) => x.times > 0 && x.match(method, path));
    if (f) {
      f.times--;
      return this.reply(method, path, ua, f.status, f.body, f.headers);
    }

    if (url.hostname === "www.pathofexile.com" && path === "/oauth/token") {
      const form = new URLSearchParams(await req.text());
      if (form.get("client_id") !== this.clientId || form.get("client_secret") !== this.clientSecret) {
        return this.reply(method, path, ua, 400, { error: "invalid_client" });
      }
      if (form.get("grant_type") === "authorization_code") {
        const c = this.codes.get(form.get("code") || "");
        this.codes.delete(form.get("code") || "");
        if (!c || this.clock.now - c.at > 30_000 || form.get("redirect_uri") !== c.redirectUri) {
          return this.reply(method, path, ua, 400, { error: "invalid_grant" });
        }
        const challenge = b64url(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(form.get("code_verifier") || "")));
        if (challenge !== c.challenge) return this.reply(method, path, ua, 400, { error: "invalid_grant" });
        return this.reply(method, path, ua, 200, this.issue(c.uuid));
      }
      if (form.get("grant_type") === "refresh_token") {
        const r = this.refresh.get(form.get("refresh_token") || "");
        if (!r) return this.reply(method, path, ua, 400, { error: "invalid_grant" });
        this.refresh.delete(form.get("refresh_token") || ""); // the old one dies at once
        return this.reply(method, path, ua, 200, this.issue(r.uuid));
      }
      return this.reply(method, path, ua, 400, { error: "unsupported_grant_type" });
    }

    if (url.hostname !== "api.pathofexile.com") return this.reply(method, path, ua, 404, { error: { code: 404 } });
    const token = /^Bearer (.+)$/.exec(req.headers.get("authorization") || "")?.[1] || "";
    const a = this.access.get(token);
    if (!a || a.expiresAt <= this.clock.now) return this.reply(method, path, ua, 401, { error: { code: 2, message: "Invalid token" } });
    const acct = this.accounts.get(a.uuid)!;

    if (method === "GET" && path === "/profile") return this.reply(method, path, ua, 200, { uuid: a.uuid, name: acct.name });
    if (method === "GET" && path === "/item-filter") {
      return this.reply(method, path, ua, 200, {
        filters: [...acct.filters.values()].map(({ id, filter_name, realm, description, version, type, public: pub }) => ({
          id, filter_name, realm, description, version, type, public: pub,
        })),
      });
    }
    const status = this.respond202 ? 202 : 200;
    const validation = { valid: this.validationValid, version: "0.4", validated: new Date(this.clock.now).toISOString() };
    if (method === "POST" && path === "/item-filter") {
      const b = (await req.json()) as MockFilter;
      if (b.public !== false) throw new Error("test failure: tried to create a public filter");
      const id = `f${++this.seq}`;
      acct.filters.set(id, { ...b, id });
      return this.reply(method, path, ua, status, { filter: { id, filter_name: b.filter_name, validation } });
    }
    const m = /^\/item-filter\/([^/]+)$/.exec(path);
    if (method === "POST" && m) {
      const existing = acct.filters.get(m[1]);
      if (!existing) return this.reply(method, path, ua, 404, { error: { code: 1, message: "Resource not found" } });
      const b = (await req.json()) as Partial<MockFilter>;
      if ("public" in b) throw new Error("test failure: an update must not touch 'public'");
      Object.assign(existing, b);
      return this.reply(method, path, ua, status, { filter: { id: existing.id, filter_name: existing.filter_name, validation } });
    }
    if (method === "DELETE") throw new Error("test failure: GGG has no delete");
    return this.reply(method, path, ua, 404, { error: { code: 1 } });
  }
}
