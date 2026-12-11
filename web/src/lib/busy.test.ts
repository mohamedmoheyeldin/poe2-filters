import { describe, expect, it } from "vitest";
import { isBusy, isBusyAnswer, noteAnswer, onBusy } from "./busy";

const answer = (status: number, type = "application/json") => ({ status, headers: new Headers({ "content-type": type }) });

describe("busy state", () => {
  it("knows the answers that mean the Worker isn't answering", () => {
    for (const s of [429, 502, 503, 504, 520, 522, 530]) expect(isBusyAnswer(answer(s))).toBe(true);
    for (const s of [200, 304, 400, 401, 404, 409, 500]) expect(isBusyAnswer(answer(s))).toBe(false);
    // Cloudflare's own HTML error page on an API path.
    expect(isBusyAnswer(answer(500, "text/html; charset=UTF-8"))).toBe(true);
    expect(isBusyAnswer(answer(404, "text/html"), false)).toBe(false);
  });

  it("tells listeners once", () => {
    const seen: boolean[] = [];
    const stop = onBusy((b) => seen.push(b));
    noteAnswer(answer(200));
    expect(isBusy()).toBe(false);
    noteAnswer(answer(429, "text/plain"));
    noteAnswer(answer(429, "text/plain"));
    expect(isBusy()).toBe(true);
    expect(seen).toEqual([false, true]);
    stop();
  });
});
