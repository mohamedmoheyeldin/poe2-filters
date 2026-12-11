import { describe, expect, it, vi } from "vitest";
import { APP_LINK_MAX, INSTALL_WORDS, appInstallLink, canInstallWithApp, installWithApp, openInApp, shareAppLink, type Page } from "../src/shared/app-link";

const CODE = "y0xNTU0BAA-_abcdefghijklmnop";

describe("Install with the app: links", () => {
  it("makes the two forms the desktop app takes", () => {
    expect(appInstallLink({ filter: "emberforge-strict" })).toBe("poe2filters://install?filter=emberforge-strict");
    expect(appInstallLink({ code: CODE })).toBe(`poe2filters://install?f=${CODE}`);
    expect(appInstallLink({ code: CODE, auto: true })).toBe(`poe2filters://install?f=${CODE}&auto=1&cls=`);
    expect(shareAppLink(CODE, true, "Witch", 3)).toBe(`poe2filters://install?f=${CODE}&auto=1&cls=Witch&level=3`);
    expect(shareAppLink(CODE, true, "all")).toBe(`poe2filters://install?f=${CODE}&auto=1&cls=all`);
    expect(shareAppLink(CODE, false, "Witch", 3)).toBe(`poe2filters://install?f=${CODE}`);
  });

  it("gives nothing for a link the app would refuse", () => {
    for (const p of [{ filter: "" }, { filter: "a/b" }, { filter: "a".repeat(81) }, { code: "short" }, { code: `${CODE}=` },
      { code: CODE, auto: true, cls: "Witch&x" }, { code: CODE, auto: true, cls: "A".repeat(21) }, { code: CODE, auto: true, level: 7 },
      { code: CODE, auto: true, level: 1.5 }, { code: "a".repeat(APP_LINK_MAX) }]) {
      expect(appInstallLink(p), JSON.stringify(p).slice(0, 80)).toBeNull();
    }
  });

  it("is offered only on Windows, Mac and Linux computers", () => {
    expect(canInstallWithApp("Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0", 0)).toBe(true);
    expect(canInstallWithApp("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1.15", 0)).toBe(true);
    expect(canInstallWithApp("Mozilla/5.0 (X11; Linux x86_64) Firefox/133.0", 0)).toBe(true);
    expect(canInstallWithApp("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1.15", 5)).toBe(false);
    expect(canInstallWithApp("Mozilla/5.0 (Linux; Android 14; Pixel 8) Mobile Safari/537.36", 5)).toBe(false);
    expect(canInstallWithApp("Mozilla/5.0 (PlayStation; PlayStation 5/2.26) AppleWebKit/605.1.15", 0)).toBe(false);
    expect(canInstallWithApp("Mozilla/5.0 (Windows NT 10.0; Win64; x64; Xbox; Xbox Series X) Edge/20.02", 0)).toBe(false);
    expect(canInstallWithApp("Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) Chrome/131.0", 0)).toBe(false);
    expect(canInstallWithApp("curl/8.0", 0)).toBe(false);
    // The Worker has a navigator too: it is not a computer that runs the app.
    expect(typeof canInstallWithApp()).toBe("boolean");
  });
});

/** A stand-in page: records listeners and where it was sent. */
function fakePage() {
  const on: Record<string, () => void> = {};
  const events = { addEventListener: (t: string, fn: () => void) => { on[t] = fn; }, removeEventListener: (t: string) => { delete on[t]; } };
  const p: Page = { win: { ...events, location: { href: "" } }, doc: { ...events, hidden: false } };
  return { p, on };
}

describe("Install with the app: opening it", () => {
  it("says opened when the page loses focus, and stops listening", () => {
    const { p, on } = fakePage();
    const done = vi.fn();
    openInApp("poe2filters://install?filter=x", done, 4000, p);
    expect(p.win.location.href).toBe("poe2filters://install?filter=x");
    on.blur();
    on.blur?.();
    expect(done).toHaveBeenCalledTimes(1);
    expect(done).toHaveBeenCalledWith("opened");
    expect(Object.keys(on)).toEqual([]);
  });

  it("says opened when the page is hidden, unsure after the wait", async () => {
    const a = fakePage();
    const done = vi.fn();
    openInApp("poe2filters://install?filter=x", done, 4000, a.p);
    a.on.visibilitychange(); // still visible: nothing yet
    expect(done).not.toHaveBeenCalled();
    a.p.doc.hidden = true;
    a.on.visibilitychange();
    expect(done).toHaveBeenCalledWith("opened");

    const b = fakePage();
    const late = await new Promise((resolve) => openInApp("poe2filters://install?filter=x", resolve, 5, b.p));
    expect(late).toBe("unsure");
  });

  it("tells the player what happens", () => {
    const say = vi.fn();
    const unsure = vi.fn();
    installWithApp(null, say, unsure);
    expect(say).toHaveBeenCalledWith(INSTALL_WORDS.tooBig, true);

    const opens: ((r: "opened" | "unsure") => void)[] = [];
    installWithApp("poe2filters://install?filter=x", say, unsure, (_url, done) => { opens.push(done); });
    expect(say).toHaveBeenLastCalledWith(INSTALL_WORDS.opening);
    opens[0]("opened");
    expect(say).toHaveBeenLastCalledWith(INSTALL_WORDS.opened);
    opens[0]("unsure");
    expect(unsure).toHaveBeenCalledTimes(1);
  });
});
