import { describe, expect, it } from "vitest";
import { dailyMaintenance } from "../src/sync/scheduler";
import { drain, release, request, signInWeb, world } from "./helpers";

const DAY = 24 * 3600 * 1000;
const status = (w: any) => w.env.DB.prepare("SELECT status FROM users").first("status");

describe("daily maintenance", () => {
  it("marks a sign-in expiring within 7 days, then needs_reconnect (tokens deleted) after expiry", async () => {
    const w = await world();
    await signInWeb(w);
    w.clock.now += 84 * DAY;
    await dailyMaintenance(w.env, w.deps);
    expect(await status(w)).toBe("expiring");
    w.clock.now += 7 * DAY;
    await dailyMaintenance(w.env, w.deps);
    expect(await status(w)).toBe("needs_reconnect");
    expect(await w.env.DB.prepare("SELECT COUNT(*) n FROM tokens").first("n")).toBe(0);
  });

  it("deletes an account's data 30 days after expiry", async () => {
    const w = await world();
    await signInWeb(w);
    w.clock.now += 91 * DAY;
    await dailyMaintenance(w.env, w.deps);
    w.clock.now += 31 * DAY;
    await dailyMaintenance(w.env, w.deps);
    expect(await w.env.DB.prepare("SELECT COUNT(*) n FROM users").first("n")).toBe(0);
    expect(await w.env.DB.prepare("SELECT COUNT(*) n FROM sessions").first("n")).toBe(0);
  });

  it("purges old OAuth states and device codes", async () => {
    const w = await world();
    await request(w, "/oauth/start?flow=web");
    await w.env.DB.prepare("INSERT INTO device_codes VALUES ('h', 'u', 'n', ?)").bind(Math.floor(w.clock.now / 1000)).run();
    w.clock.now += 11 * 60_000;
    await dailyMaintenance(w.env, w.deps);
    expect(await w.env.DB.prepare("SELECT COUNT(*) n FROM oauth_states").first("n")).toBe(0);
    expect(await w.env.DB.prepare("SELECT COUNT(*) n FROM device_codes").first("n")).toBe(0);
  });

  it("re-queues failed selections once a day, but not 'limit reached'", async () => {
    const w = await world();
    await release(w, "a".repeat(40), "1");
    const { sid, csrf } = await signInWeb(w);
    await request(w, "/api/selections", { method: "PUT", cookie: sid, csrf, body: JSON.stringify({ selections: [{ filter_key: "0-SOFT|NORMAL" }] }) });
    await drain(w);
    await w.env.DB.prepare("UPDATE selections SET last_error = 'GGG refused the upload (400).'").run();
    await dailyMaintenance(w.env, w.deps);
    expect(w.queue.take()).toEqual([{ account_uuid: "uuid-1", reason: "retry" }]);
    await w.env.DB.prepare("UPDATE selections SET last_error = 'Limit reached: x'").run();
    await dailyMaintenance(w.env, w.deps);
    expect(w.queue.take()).toEqual([]);
  });
});
