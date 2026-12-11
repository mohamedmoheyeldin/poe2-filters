import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { InstallWithApp } from "./install-with-app";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const WINDOWS = { userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0", maxTouchPoints: 0 };

describe("InstallWithApp", () => {
  it("is not there on a phone", () => {
    vi.stubGlobal("navigator", { userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Mobile/15E148", maxTouchPoints: 5 });
    render(<InstallWithApp link={() => "poe2filters://install?filter=x"} />);
    expect(screen.queryByRole("button", { name: "Install with the app" })).toBeNull();
  });

  it("opens the link and says what happens, then points to the download when the app didn't open", async () => {
    vi.stubGlobal("navigator", WINDOWS);
    let finish: (r: "opened" | "unsure") => void = () => {};
    const open = vi.fn((_url: string, done: (r: "opened" | "unsure") => void) => { finish = done; });
    render(<InstallWithApp link={async () => "poe2filters://install?filter=x"} open={open} />);
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Install with the app" })); });
    expect(open).toHaveBeenCalledWith("poe2filters://install?filter=x", expect.any(Function));
    expect(screen.getByRole("status").textContent).toMatch(/Opening the desktop app/);
    act(() => finish("opened"));
    expect(screen.getByRole("status").textContent).toMatch(/asks before it installs/);
    act(() => finish("unsure"));
    expect(screen.getByRole("link", { name: "Get the free desktop app" }).getAttribute("href")).toBe("/desktop");
  });

  it("says when a filter is too big for a link", async () => {
    vi.stubGlobal("navigator", WINDOWS);
    const open = vi.fn();
    render(<InstallWithApp link={() => null} open={open} />);
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Install with the app" })); });
    expect(open).not.toHaveBeenCalled();
    expect(screen.getByRole("status").textContent).toMatch(/too many changes/);
  });
});
