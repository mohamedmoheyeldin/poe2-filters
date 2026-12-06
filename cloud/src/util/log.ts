/**
 * Structured logging that never writes secrets: any field whose name looks like a
 * credential is replaced, and long token-like strings inside messages are masked.
 */
const SECRET_KEY = /(token|secret|verifier|cookie|authorization|password|sealed|pepper)|^(code|sid|key|state|nonce)$/i;
const TOKENISH = /[A-Za-z0-9_\-+/=.]{32,}/g;

export function redact(value: unknown, depth = 0): unknown {
  if (depth > 5) return "[deep]";
  if (typeof value === "string") return value.replace(TOKENISH, "[redacted]");
  if (Array.isArray(value)) return value.map((v) => redact(v, depth + 1));
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      out[k] = SECRET_KEY.test(k) ? "[redacted]" : redact(v, depth + 1);
    }
    return out;
  }
  return value;
}

export function log(event: string, fields: Record<string, unknown> = {}): void {
  console.log(JSON.stringify({ event, ...(redact(fields) as object) }));
}
