import { describe, expect, it } from "vitest";
import { langSwitchUrl } from "./lang-switch";
import { localPath } from "@shared/i18n";

const here = { origin: "https://poe2filters.com", hash: "#part" };

describe("langSwitchUrl", () => {
  it("keeps a translated page and its #part", () => {
    expect(langSwitchUrl("de", "/", here)).toBe(`https://poe2filters.com${localPath("/", "de")}#part`);
  });

  it("sends an untranslated page to that language's home page", () => {
    expect(langSwitchUrl("de", "/no-such-page", { ...here, hash: "" })).toBe(`https://poe2filters.com${localPath("/", "de")}`);
  });

  it("refuses anything that isn't a site language", () => {
    expect(langSwitchUrl("javascript:alert(1)", "/", here)).toBeNull();
    expect(langSwitchUrl("xx", "/", here)).toBeNull();
  });
});
