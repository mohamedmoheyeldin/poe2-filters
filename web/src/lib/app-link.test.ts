import { describe, expect, it } from "vitest";
import { APP_LINK_MAX, appInstallLink, canInstallWithApp } from "@shared/app-link";

const CODE = "y0xNTU0BAA-_abcdefghijklmnop";

describe("Install with the app links", () => {
  it("makes the two forms the desktop app takes", () => {
    expect(appInstallLink({ filter: "emberforge-strict" })).toBe("poe2filters://install?filter=emberforge-strict");
    expect(appInstallLink({ code: CODE })).toBe(`poe2filters://install?f=${CODE}`);
    expect(appInstallLink({ code: CODE, auto: true, cls: "" })).toBe(`poe2filters://install?f=${CODE}&auto=1&cls=`);
    expect(appInstallLink({ code: CODE, auto: true, cls: "Witch", level: 3 })).toBe(`poe2filters://install?f=${CODE}&auto=1&cls=Witch&level=3`);
  });

  it("gives nothing for a link the app would refuse", () => {
    expect(appInstallLink({ filter: "" })).toBeNull();
    expect(appInstallLink({ filter: "a/b" })).toBeNull();
    expect(appInstallLink({ filter: "a".repeat(81) })).toBeNull();
    expect(appInstallLink({ code: "short" })).toBeNull();
    expect(appInstallLink({ code: `${CODE}=` })).toBeNull();
    expect(appInstallLink({ code: CODE, auto: true, cls: "Witch&x" })).toBeNull();
    expect(appInstallLink({ code: CODE, auto: true, cls: "", level: 7 })).toBeNull();
    expect(appInstallLink({ code: "a".repeat(APP_LINK_MAX) })).toBeNull();
  });

  it("shows the button only on Windows, Mac and Linux computers", () => {
    expect(canInstallWithApp("Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0", 0)).toBe(true);
    expect(canInstallWithApp("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1.15", 0)).toBe(true);
    expect(canInstallWithApp("Mozilla/5.0 (X11; Linux x86_64) Firefox/133.0", 0)).toBe(true);
    // iPad asking for the desktop site, phones, consoles and Chromebooks.
    expect(canInstallWithApp("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1.15", 5)).toBe(false);
    expect(canInstallWithApp("Mozilla/5.0 (Linux; Android 14; Pixel 8) Mobile Safari/537.36", 5)).toBe(false);
    expect(canInstallWithApp("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Mobile/15E148", 5)).toBe(false);
    expect(canInstallWithApp("Mozilla/5.0 (PlayStation; PlayStation 5/2.26) AppleWebKit/605.1.15", 0)).toBe(false);
    expect(canInstallWithApp("Mozilla/5.0 (Windows NT 10.0; Win64; x64; Xbox; Xbox Series X) Edge/20.02", 0)).toBe(false);
    expect(canInstallWithApp("Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) Chrome/131.0", 0)).toBe(false);
  });
});
