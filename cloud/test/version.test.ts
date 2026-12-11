import { describe, expect, it } from "vitest";
import { APP_VERSION, SITE_VERSION } from "../src/shared/version";
import { APP_RELEASES } from "../src/shared/app-releases";
import { CHANGELOG } from "../src/shared/changelog-data";

// Players only ever see release names ("Beta V10"), never build numbers ("0.12.0").
const BUILD_NUMBER = /\b\d+\.\d+\.\d+\b/;

describe("the version names players see", () => {
  it("the website's name is a release name from the changelog, not a build number", () => {
    expect(SITE_VERSION).not.toMatch(BUILD_NUMBER);
    expect(CHANGELOG.map((r) => r.name)).toContain(SITE_VERSION);
  });

  it("the app's name is the newest release that shipped an app build", () => {
    expect(APP_VERSION).toBe(APP_RELEASES[0]!.name);
    expect(APP_VERSION).not.toMatch(BUILD_NUMBER);
    expect(APP_RELEASES[0]!.build).toMatch(/^\d+\.\d+\.\d+$/);
  });
});
