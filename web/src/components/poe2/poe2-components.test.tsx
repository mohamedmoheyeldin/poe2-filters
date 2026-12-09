import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { Style } from "@filter/style";

vi.mock("@filter/sound", () => ({ playAlert: vi.fn(), playSound: vi.fn(), ALERT_IDS: ["1", "2", "3"] }));
import { playSound } from "@filter/sound";
import { ItemLabel, MinimapIcon } from "./item-label";
import { LootPreview } from "./loot-preview";
import { TierEditor } from "./tier-editor";
import { RuleCard } from "./rule-card";
import { DiffView, FilterCard, RatingStars, TierListBoard } from "./community";
import { GameStagePicker, StrictnessSelector, UpdatePrompt } from "./pickers";

afterEach(cleanup);

const S: Style = { size: 45, text: [255, 0, 0, 255], border: [255, 0, 0, 255], bg: [255, 255, 255, 255], sound: { id: "6", vol: 150 }, effect: { color: "Red", temp: false }, icon: { size: 0, color: "Red", shape: "Star" } };

describe("ItemLabel", () => {
  it("draws the label with the rule's colors and a readable description", () => {
    render(<ItemLabel text="Divine Orb" look={S} />);
    const el = screen.getByTitle(/Divine Orb: size 45, red beam, red star map icon, sound 6/);
    expect(el.style.color).toBe("rgb(255, 0, 0)");
    expect(el.style.background).toContain("rgb(255, 255, 255)");
  });
  it("plays the sound on click and hides hidden items unless asked", () => {
    render(<ItemLabel text="Divine Orb" look={S} playSound />);
    fireEvent.click(screen.getByRole("button"));
    expect(playSound).toHaveBeenCalledWith(expect.objectContaining({ id: "6", vol: 150 }));
    const { container } = render(<ItemLabel text="Junk" look={{ hide: true }} showHidden={false} />);
    expect(container.textContent).toBe("");
  });
  it("labels map icons for screen readers", () => {
    render(<MinimapIcon icon={{ size: 1, color: "Cyan", shape: "Kite" }} />);
    expect(screen.getByRole("img", { name: "Cyan Kite map icon" })).toBeTruthy();
  });
});

describe("LootPreview", () => {
  it("shows an empty state and a loading state", () => {
    render(<LootPreview items={[]} background="cave" emptyText="Nothing here" />);
    expect(screen.getByText("Nothing here")).toBeTruthy();
    cleanup();
    render(<LootPreview items={[]} background="cave" isLoading />);
    expect(screen.getByText(/Loading the preview/)).toBeTruthy();
  });
  it("hides hidden items unless showHidden, and reports clicks", () => {
    const onSelect = vi.fn();
    const items = [{ key: "a", text: "Shown", look: S }, { key: "b", text: "Hidden", look: { hide: true } }];
    render(<LootPreview items={items} background="cave" onSelect={onSelect} />);
    expect(screen.queryByText("Hidden")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /^Shown:/ }));
    expect(onSelect).toHaveBeenCalledWith(items[0]);
  });
});

describe("TierEditor", () => {
  it("moves an item with its menu and toggles a tier", () => {
    const onMove = vi.fn();
    const onToggle = vi.fn();
    render(<TierEditor rows={[{ id: "s", name: "S tier", look: S, items: ["Divine Orb"] }, { id: "a", name: "A tier", look: S, items: [] }]} onMove={onMove} onToggle={onToggle} />);
    fireEvent.change(screen.getByLabelText("Move Divine Orb to"), { target: { value: "a" } });
    expect(onMove).toHaveBeenCalledWith("Divine Orb", "a");
    fireEvent.click(screen.getAllByLabelText("Shown")[0]);
    expect(onToggle).toHaveBeenCalledWith("s", false);
  });
  it("has an empty state", () => {
    render(<TierEditor rows={[]} onMove={() => {}} onToggle={() => {}} />);
    expect(screen.getByText(/no tiers/)).toBeTruthy();
  });
});

describe("RuleCard", () => {
  it("explains a broken condition in plain words", () => {
    render(<RuleCard rule={{ id: "r", on: true, name: "Mine", action: "Show", conds: ["StackSize >= lots"], style: S, cont: false }} onChange={() => {}} onDelete={() => {}} />);
    expect(screen.getByRole("alert").textContent).toMatch(/whole number/);
  });
  it("adds a condition", () => {
    const onChange = vi.fn();
    render(<RuleCard rule={{ id: "r", on: true, name: "Mine", action: "Hide", conds: [], style: {}, cont: false }} onChange={onChange} onDelete={() => {}} />);
    expect(screen.getByText(/matches every item/)).toBeTruthy();
    fireEvent.click(screen.getByText("Add condition"));
    expect(onChange.mock.calls[0][0].conds).toEqual(['BaseType == ""']);
  });
});

describe("community pieces", () => {
  it("RatingStars rates and shows the average", () => {
    const onRate = vi.fn();
    render(<RatingStars value={3.5} count={4} onRate={onRate} />);
    fireEvent.click(screen.getByRole("radio", { name: "5 stars" }));
    expect(onRate).toHaveBeenCalledWith(5);
    expect(screen.getByText("3.5 (4)")).toBeTruthy();
  });
  it("DiffView groups by area and collapses long lists", () => {
    const lines = Array.from({ length: 10 }, (_, i) => ({ area: i < 5 ? "Currency" : "Uniques", change: `change ${i}` }));
    render(<DiffView lines={lines} limit={3} />);
    expect(screen.getAllByRole("listitem")).toHaveLength(3);
    fireEvent.click(screen.getByText("Show all 10 changes"));
    expect(screen.getAllByRole("listitem")).toHaveLength(10);
  });
  it("FilterCard and TierListBoard render data and empty states", () => {
    const f = { id: "1", slug: "s", name: "My Filter", description: "d", author: "A", classes: ["Ranger"], ascendancies: [], purpose: ["leveling"], strictness: "soft", downloads: 1200, rating: null, ratingCount: 0, diffSummary: [] };
    render(<FilterCard f={f} href="/f/s" />);
    expect(screen.getByRole("link", { name: "My Filter" }).getAttribute("href")).toBe("/f/s");
    expect(screen.getByText("Leveling")).toBeTruthy();
    cleanup();
    render(<TierListBoard title="Top" items={[]} hrefOf={() => "#"} />);
    expect(screen.getByText(/No filters here yet/)).toBeTruthy();
  });
});

describe("setup pickers and update prompt", () => {
  it("game stage picks a strictness", () => {
    const onChange = vi.fn();
    render(<GameStagePicker value="campaign" onChange={onChange} />);
    fireEvent.click(screen.getByRole("radio", { name: /Early endgame/ }));
    expect(onChange).toHaveBeenCalledWith("early", "very-strict");
  });
  it("strictness selector marks the selection", () => {
    render(<StrictnessSelector value="strict" onChange={() => {}} />);
    expect(screen.getByRole("radio", { name: "Strict: Mid endgame" }).getAttribute("aria-checked")).toBe("true");
  });
  it("update prompt offers Update now and Later", () => {
    const onUpdate = vi.fn();
    const onLater = vi.fn();
    render(<UpdatePrompt version="0.3.0" notes={["Faster"]} onUpdate={onUpdate} onLater={onLater} />);
    fireEvent.click(screen.getByText("Update now"));
    fireEvent.click(screen.getByText("Later"));
    expect(onUpdate).toHaveBeenCalled();
    expect(onLater).toHaveBeenCalled();
  });
});
