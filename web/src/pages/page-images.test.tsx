/**
 * The pages load small WebP pictures, never the large PNG originals (cloud/public/img).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render } from "@testing-library/react";
import { FilterPrintCard } from "@/components/poe2/filter-print-card";
import { lookName } from "@/lib/filter-build";
import { Picker } from "@/components/poe2/search-panel";

beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn(() => Promise.resolve(new Response("{}", { status: 404 }))));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const sources = (el: HTMLElement) => [...el.querySelectorAll("img")].map((i) => i.getAttribute("src") ?? "");
const noBigPng = (srcs: string[]) => expect(srcs.filter((s) => /\/img\/(logo|logo-emblem|dashboard[^/]*)\.png$/.test(s))).toEqual([]);

describe("pictures on the pages", () => {
  it("the printable filter card uses the small WebP emblem", () => {
    const { container } = render(<FilterPrintCard f={{ name: "Test", by: "Someone", tags: ["a"], labels: [], url: "poe2filters.com/f/x" }} />);
    expect(sources(container)).toContain("/img/logo-emblem.webp");
  });

  it("the Adaptive Filtering page shows the 80 px WebP logo in its alert", async () => {
    const { default: AdaptivePage } = await import("./adaptive");
    const { container } = render(<AdaptivePage />);
    expect(sources(container)).toContain("/img/logo-80.webp");
    noBigPng(sources(container));
  });

  it("the design page shows the emblem as WebP", async () => {
    const { default: DesignPage } = await import("./design");
    const { container } = render(<DesignPage />);
    expect(sources(container).filter((s) => s === "/img/logo-emblem.webp").length).toBeGreaterThanOrEqual(3);
    noBigPng(sources(container));
  });

  it("the home page offers phones a smaller dashboard picture", async () => {
    const { default: HomePage } = await import("./home");
    const { container } = render(<HomePage />);
    const img = [...container.querySelectorAll("img")].find((i) => i.getAttribute("src") === "/img/dashboard.webp");
    expect(img?.getAttribute("srcset")).toContain("/img/dashboard-800.webp 800w");
  });

  it("still names looks and draws the picker after the unused pieces were removed", () => {
    expect(lookName("no-such-look")).toBe("");
    const { container } = render(<Picker label="Look" value="a" options={[{ value: "a", label: "A" }]} onChange={() => {}} />);
    expect(container.textContent).toContain("A");
  });
});
