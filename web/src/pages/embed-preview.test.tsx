import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen } from "@testing-library/react";

vi.mock("@filter/sound", () => ({ playAlert: vi.fn(), playSound: vi.fn(), ALERT_IDS: ["1", "2", "3"] }));
import EmbedPreview from "./embed-preview";

// jsdom has no ResizeObserver: keep the callback so the test can say "the content resized".
const observers: (() => void)[] = [];
const resized = () => observers.forEach((cb) => cb());
vi.stubGlobal("ResizeObserver", class { constructor(cb: () => void) { observers.push(cb); } observe() {} disconnect() {} });

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const fromHost = (data: unknown) => act(() => { window.dispatchEvent(new MessageEvent("message", { data, origin: location.origin, source: window })); });
const heights = (spy: { mock: { calls: unknown[][] } }) => spy.mock.calls.filter(([m]) => (m as { type?: string }).type === "poe2f-height");

describe("/embed/preview", () => {
  it("draws nothing and sends no height until the editor sends the first pile", () => {
    const sent = vi.spyOn(window, "postMessage");
    const { container } = render(<EmbedPreview />);
    expect(sent).toHaveBeenCalledWith({ type: "poe2f-ready" }, location.origin);
    expect(container.querySelector("main")?.getAttribute("aria-busy")).toBe("true");
    expect(container.querySelector(".lp2")).toBeNull();
    // No scroll bar in the frame: the editor sizes it to the content.
    expect(document.documentElement.style.overflow).toBe("hidden");
    resized();
    expect(heights(sent)).toEqual([]);

    fromHost({ type: "poe2f-preview", items: [{ key: "0-Divine Orb", text: "Divine Orb", look: { size: 45 } }], stage: "maps", note: "Picked for maps", seed: 7, alt: false, empty: "Nothing here" });
    expect(container.querySelector("main")?.hasAttribute("aria-busy")).toBe(false);
    expect(screen.getAllByText("Divine Orb").length).toBeGreaterThan(0);
    expect(screen.getByText("Picked for maps")).toBeTruthy();
    resized();
    expect(heights(sent)).toHaveLength(1);
  });

  it("ignores messages that aren't a preview", () => {
    const { container } = render(<EmbedPreview />);
    fromHost({ type: "something-else", items: [] });
    expect(container.querySelector(".lp2")).toBeNull();
  });
});
