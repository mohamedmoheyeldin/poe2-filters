import { describe, expect, it } from "vitest";
import { messageWhen } from "../src/editor/frame-message";
import { drawNav, leavesTab, fillShell, navHtml, cardHtml, iconHtml, wireNav, type Mode } from "../src/editor/shell-html";
import page from "../public/editor.html?raw";

describe("editor page shell", () => {
  it("has the tab bar and filter card written in, so the page doesn't jump when the script draws them", () => {
    expect(page).toContain(navHtml());
    expect(page).toContain(cardHtml());
    // Up to date: building again changes nothing (run node scripts/build-editor.mjs and commit if this fails).
    expect(fillShell(page)).toBe(page);
  });
  it("starts in Simple mode, as a first visit does", () => {
    expect(page).toMatch(/<body class="[^"]*\bmode-simple\b/);
    expect(navHtml()).toContain('data-tab="rules" title="Rules (R)" hidden');
    expect(navHtml("advanced")).not.toContain(" hidden");
  });
  it("hooks the mode switch and Find up to the editor", () => {
    const fake = (mode?: string) => { const fns: (() => void)[] = []; return { dataset: mode ? { mode } : {}, addEventListener: (_: "click", fn: () => void) => fns.push(fn), click: () => fns.forEach((f) => f()) }; };
    const simple = fake("simple"), advanced = fake("advanced"), find = fake();
    const picked: Mode[] = [];
    let found = 0, ready = false;
    wireNav({ querySelectorAll: () => [simple, advanced], querySelector: () => find }, { mode: (m) => picked.push(m), find: () => found++, ready: () => ready });
    advanced.click(); simple.click(); find.click();
    expect(picked).toEqual(["advanced", "simple"]);
    expect(found).toBe(0); // the filter hasn't loaded yet
    ready = true;
    find.click();
    expect(found).toBe(1);
    // A page without the Find button still gets its mode switch.
    expect(() => wireNav({ querySelectorAll: () => [], querySelector: () => null }, { mode: () => {}, find: () => {}, ready: () => true })).not.toThrow();
  });
  it("draws the bar in the asked mode before hooking it up", () => {
    const nav = { innerHTML: "", querySelectorAll: () => [], querySelector: () => null };
    drawNav(nav, "advanced", { mode: () => {}, find: () => {}, ready: () => true });
    expect(nav.innerHTML).toBe(navHtml("advanced"));
  });
  it("draws unknown icons as the help icon and escapes the filter name", () => {
    expect(iconHtml("nope")).toBe(iconHtml("help"));
    expect(cardHtml('<b>"Mine" & yours</b>')).toContain("&lt;b&gt;&quot;Mine&quot; &amp; yours&lt;/b&gt;");
  });
  it("refuses a page without the markers", () => {
    expect(() => fillShell("<html></html>")).toThrow(/shell:/);
  });
  it("goes back to Setup only when Simple mode hides the open tab", () => {
    expect(leavesTab("simple", "rules")).toBe(true);
    expect(leavesTab("simple", "sounds")).toBe(false);
    expect(leavesTab("advanced", "rules")).toBe(false);
  });
  it("makes a preview message only once the frame can take it", () => {
    let made = 0;
    const make = () => ({ n: ++made });
    expect(messageWhen(false, make)).toBe(make);
    expect(made).toBe(0);
    expect(messageWhen(true, make)).toEqual({ n: 1 });
    expect(messageWhen(true, { type: "plain" })).toEqual({ type: "plain" });
  });
});
