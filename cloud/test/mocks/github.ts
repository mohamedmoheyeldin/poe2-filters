/** In-memory GitHub: commits/main with ETags, git trees, raw file downloads. */
export interface RepoFile {
  path: string;
  text: string;
}

export class MockGitHub {
  readonly repo = "NeverSinkDev/NeverSink-Filter-for-PoE2";
  sha = "";
  files = new Map<string, { text: string; blob: string }>();
  calls: { url: string; status: number; auth: boolean }[] = [];
  failRaw = false;

  /** Publish a commit. Blob hashes change only when a file's text changes. */
  async publish(sha: string, files: RepoFile[]): Promise<void> {
    this.sha = sha;
    this.files.clear();
    for (const f of files) {
      const d = await crypto.subtle.digest("SHA-1", new TextEncoder().encode(f.text));
      const blob = [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
      this.files.set(f.path, { text: f.text, blob });
    }
  }

  private reply(url: string, req: Request, status: number, body: BodyInit | null, headers: Record<string, string> = {}): Response {
    this.calls.push({ url, status, auth: !!req.headers.get("authorization") });
    return new Response(body, { status, headers });
  }

  async handle(req: Request): Promise<Response> {
    const url = new URL(req.url);
    const etag = `"${this.sha}"`;
    if (url.hostname === "api.github.com") {
      if (url.pathname === `/repos/${this.repo}/commits/main`) {
        if (req.headers.get("if-none-match") === etag) return this.reply(req.url, req, 304, null);
        return this.reply(req.url, req, 200, JSON.stringify({ sha: this.sha }), { etag, "content-type": "application/json" });
      }
      const t = new RegExp(`^/repos/${this.repo}/git/trees/([0-9a-f]+)$`).exec(url.pathname);
      if (t && t[1] === this.sha) {
        const tree = [...this.files].map(([path, f]) => ({ path, type: "blob", sha: f.blob }));
        tree.push({ path: "ADDITIONAL-FILES", type: "tree", sha: "0".repeat(40) });
        return this.reply(req.url, req, 200, JSON.stringify({ sha: this.sha, tree }), { "content-type": "application/json" });
      }
    }
    if (url.hostname === "raw.githubusercontent.com") {
      const prefix = `/${this.repo}/${this.sha}/`;
      if (!this.failRaw && url.pathname.startsWith(prefix)) {
        const path = url.pathname.slice(prefix.length).split("/").map(decodeURIComponent).join("/");
        const f = this.files.get(path);
        if (f) return this.reply(req.url, req, 200, f.text);
      }
    }
    return this.reply(req.url, req, 404, "not found");
  }
}

/** A small NeverSink-like repo: 3 strictness levels × 2 styles + files that must be ignored. */
export function neverSinkFiles(version: string, levels = [0, 2, 3]): RepoFile[] {
  const names = ["SOFT", "REGULAR", "SEMI-STRICT", "STRICT", "VERY-STRICT", "UBER-STRICT", "UBER-PLUS-STRICT"];
  const files: RepoFile[] = [];
  for (const n of levels) {
    const label = `${n}-${names[n]}`;
    files.push({ path: `NeverSink's filter 2 - ${label}.filter`, text: `#   VERSION:  ${version}\n# ${label} normal\nShow\n` });
    files.push({
      path: `(STYLE) DARKMODE/NeverSink's filter 2 - ${label} (darkmode) .filter`,
      text: `#   VERSION:  ${version}\n# ${label} dark\nShow\n`,
    });
  }
  files.push({ path: "README.md", text: "readme" });
  files.push({ path: "ADDITIONAL-FILES/Deprecated/Old - 1-REGULAR.filter", text: "old" });
  return files;
}
