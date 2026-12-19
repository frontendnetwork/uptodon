import request from "supertest";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createApp } from "./app";
import { loadConfig } from "./config";
import { runBot } from "./bot";
import { getUptimeStatus } from "./providers/uptimerobot";
import http from "http";
import { getPreviousStatus, postStatus } from "./mastodon";

const env = { INSTANCE: "https://example.social", APP_NAME: "Uptodon", SECRET: "secret", PROVIDER: "uptimerobot", TRIGGER_SECRET: "trigger-secret", UPTIME_ROBOT_API_KEY: "key", UP_MSG: "is up again", DOWN_MSG: "is down" };
const config = loadConfig(env);
const client = (history: unknown = []) => ({ get: vi.fn().mockResolvedValueOnce({ data: { id: "1234567890123456789" } }).mockResolvedValueOnce({ data: history }), post: vi.fn().mockResolvedValue({ data: { id: "media-id" } }) });
const poll = (status: unknown) => vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => ({ monitors: [{ status }] }) }));
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe("configuration", () => {
  it("requires credentials and distinct nonempty messages", () => {
    expect(() => loadConfig({})).toThrow();
    expect(() => loadConfig({ ...env, PROVIDER: "other" })).toThrow();
    expect(() => loadConfig({ ...env, TRIGGER_SECRET: " " })).toThrow();
    expect(() => loadConfig({ ...env, TRIGGER_SECRET: "secret" })).toThrow();
    expect(() => loadConfig({ ...env, UP_MSG: "  " })).toThrow();
    expect(() => loadConfig({ ...env, UP_MSG: "is  down" })).toThrow();
  });
});
describe("transitions", () => {
  it.each([
    [undefined, 2, "noop"], [undefined, 9, "posted-down"], [undefined, 1, "noop"],
    ["up", 2, "noop"], ["up", 9, "posted-down"], ["up", 1, "noop"],
    ["down", 2, "posted-up"], ["down", 9, "noop"], ["down", 1, "noop"],
  ])("%s to %s yields %s", async (previous, current, action) => {
    poll(current);
    const c = client(previous ? [{ content: previous === "up" ? "is up again" : "is down" }] : []);
    expect((await runBot(c, config)).action).toBe(action);
    if (current === 1) expect(c.get).not.toHaveBeenCalled();
    else expect(c.get.mock.calls).toEqual([["accounts/verify_credentials"], ["accounts/1234567890123456789/statuses", { limit: 20 }]]);
    expect(c.post.mock.calls).toEqual(action === "noop" ? [] : [["statuses", { status: action === "posted-up" ? "is up again" : "is down" }]]);
    expect(fetch).toHaveBeenCalledWith("https://api.uptimerobot.com/v2/getMonitors", { method: "POST", headers: { "cache-control": "no-cache", "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ api_key: "key", format: "json" }) });
  });
});
describe("Better Stack polling", () => {
  const betterEnv = { ...env, PROVIDER: "betterstack", UPTIME_ROBOT_API_KEY: "", BETTERSTACK_API_TOKEN: "better-token", BETTERSTACK_MONITOR_ID: "id/123" };
  const betterConfig = loadConfig(betterEnv);
  const betterPoll = (body: unknown, ok = true) => vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok, json: async () => body }));
  it("requires only the selected provider's credentials", () => {
    expect(() => loadConfig(betterEnv)).not.toThrow();
    expect(() => loadConfig({ ...betterEnv, BETTERSTACK_API_TOKEN: " " })).toThrow(/BETTERSTACK_API_TOKEN/);
    expect(() => loadConfig({ ...betterEnv, BETTERSTACK_MONITOR_ID: "" })).toThrow(/BETTERSTACK_MONITOR_ID/);
    expect(() => loadConfig({ ...env, UPTIME_ROBOT_API_KEY: "" })).toThrow(/UPTIME_ROBOT_API_KEY/);
    expect(() => loadConfig(env)).not.toThrow();
  });
  it.each([["down", [], "posted-down"], ["up", [{ content: "is down" }], "posted-up"], ["up", [], "noop"], ["down", [{ content: "is down" }], "noop"]])("handles %s transitions", async (status, history, action) => {
    betterPoll({ data: { attributes: { status } } });
    const c = client(history);
    await request(createApp(betterConfig, c)).get("/check").set("Authorization", "Bearer trigger-secret").expect(200, { action });
    expect(fetch).toHaveBeenCalledWith("https://incidents.betterstack.com/api/v6/monitors/id%2F123", { method: "GET", headers: { Authorization: "Bearer better-token" } });
    expect(c.post.mock.calls).toEqual(action === "noop" ? [] : [["statuses", { status: action === "posted-up" ? "is up again" : "is down" }]]);
  });
  it.each(["validating", "paused", "maintenance", "pending", "UP", ""])("ignores intermediate status %s", async status => {
    betterPoll({ data: { attributes: { status } } }); const c = client();
    await request(createApp(betterConfig, c)).get("/check?token=trigger-secret").expect(200, { action: "noop" });
    expect(c.get).not.toHaveBeenCalled(); expect(c.post).not.toHaveBeenCalled();
  });
  it.each([null, {}, { data: {} }, { data: { attributes: { status: null } } }, { data: { attributes: { status: 2 } } }])("rejects malformed responses", async body => {
    betterPoll(body); const c = client(); const log = vi.spyOn(console, "error").mockImplementation(() => {});
    await request(createApp(betterConfig, c)).get("/check").set("Authorization", "Bearer trigger-secret").expect(502, { error: "Upstream failure" });
    expect(c.get).not.toHaveBeenCalled(); expect(c.post).not.toHaveBeenCalled();
    expect(log).toHaveBeenCalledWith("provider=betterstack operation=poll status=502");
  });
  it.each(["http", "network", "json"])("sanitizes %s failures", async kind => {
    const f = kind === "network" ? vi.fn().mockRejectedValue(new Error("better-token")) : vi.fn().mockResolvedValue({ ok: kind !== "http", json: async () => { throw new Error("better-token"); } });
    vi.stubGlobal("fetch", f); const c = client(); const log = vi.spyOn(console, "error").mockImplementation(() => {});
    await request(createApp(betterConfig, c)).get("/check").set("Authorization", "Bearer trigger-secret").expect(502, { error: "Upstream failure" });
    expect(c.get).not.toHaveBeenCalled(); expect(c.post).not.toHaveBeenCalled(); expect(JSON.stringify(log.mock.calls)).not.toContain("better-token");
  });
});
describe("history", () => {
  it("scans unrelated posts, boosts, replies and mismatched apps; decodes entities and whitespace", async () => {
    const c = client([{ content: "is down but not an announcement" }, { content: "is down", reblog: {} }, { content: "is down", in_reply_to_id: "1" }, { content: "is down", application: { name: "other" } }, { content: "<p>#tag is&nbsp;<b>up</b><br>again</p>", application: null }]);
    await expect(getPreviousStatus(c, config)).resolves.toBe("up");
  });
  it("recognizes named and numeric entities without interpreting encoded markup", async () => {
    const c = client([{ content: "<p>&lt;ok&gt; &amp; &#x1F600;</p>" }]);
    await expect(getPreviousStatus(c, { ...config, downMessage: "<ok> & 😀" })).resolves.toBe("down");
  });
  it("compares complete messages and reaches the twentieth post", async () => {
    const c = client([...Array.from({ length: 19 }, () => ({ content: "is down today" })), { content: "is down" }]);
    await expect(getPreviousStatus(c, config)).resolves.toBe("down");
  });
  it.each([{ history: null }, { history: {} }, { history: [{ content: 3 }] }])("rejects invalid history", async ({ history }) => {
    const c = client(history); await expect(getPreviousStatus(c, config)).rejects.toThrow(); expect(c.post).not.toHaveBeenCalled();
  });
  it("ignores a recognizable twenty-first post", async () => {
    const c = client([...Array.from({ length: 20 }, () => ({ content: "unrelated" })), { content: "is down" }]);
    await expect(getPreviousStatus(c, config)).resolves.toBeUndefined();
  });
  it("uses the newest recognizable announcement", async () => {
    const c = client([{ content: "unrelated" }, { content: "is up again" }, { content: "is down" }]);
    await expect(getPreviousStatus(c, config)).resolves.toBe("up");
  });
  it("fails closed on missing identity or lookup failure", async () => {
    for (const get of [vi.fn().mockResolvedValue({ data: {} }), vi.fn().mockRejectedValue(new Error("failed")), vi.fn().mockResolvedValueOnce({ data: { id: "1" } }).mockRejectedValueOnce(new Error("failed"))]) {
      poll(9); const c = { get, post: vi.fn() }; await expect(runBot(c, config)).rejects.toThrow(); expect(c.post).not.toHaveBeenCalled();
    }
  });
});
describe("polling and routes", () => {
  it.each([{ monitors: [] }, { monitors: [{ status: 2 }, { status: 9 }] }, { monitors: [{ status: "2" }] }])("rejects invalid monitors", async ({ monitors }) => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => ({ monitors }) }));
    const c = client(); await expect(runBot(c, config)).rejects.toThrow(); expect(c.get).not.toHaveBeenCalled(); expect(c.post).not.toHaveBeenCalled();
  });
  it("maps unknown numeric statuses", async () => { poll(8); if (config.provider !== "uptimerobot") throw new Error("wrong provider"); await expect(getUptimeStatus(config)).resolves.toBe("unknown"); });
  it("authenticates bearer and query triggers", async () => {
    poll(1); const c = client(); const app = createApp(config, c);
    for (const r of [request(app).get("/check").set("Authorization", "Bearer trigger-secret"), request(app).get("/check?token=trigger-secret")]) {
      const response = await r.expect(200, { action: "noop" }); expect(response.headers["cache-control"]).toBe("no-store");
    }
    expect(fetch).toHaveBeenCalledTimes(2); expect(c.get).not.toHaveBeenCalled();
  });
  it("rejects invalid credentials and strict routes without calls", async () => {
    poll(9); const c = client(); const app = createApp(config, c);
    for (const r of [request(app).get("/check"), request(app).get("/check?token=wrong"), request(app).get("/check?token=trigger-secret&token=trigger-secret"), request(app).get("/check?token=trigger-secret").set("Authorization", "Bearer trigger-secret"), request(app).get("/check").set("Authorization", "Basic trigger-secret"), request(app).get("/check").set("Authorization", "Bearer wrong")]) {
      const response = await r.expect(401); expect(response.headers["cache-control"]).toBe("no-store");
    }
    await request(app).get("/healthz").expect(200, { status: "ok" });
    await request(app).head("/check").expect(404);
    for (const path of ["/", "/anything", "/webhook", "/check/", "/CHECK"]) await request(app).get(path).expect(404);
    await request(app).post("/check").expect(404);
    expect(fetch).not.toHaveBeenCalled(); expect(c.get).not.toHaveBeenCalled(); expect(c.post).not.toHaveBeenCalled();
  });
  it("rejects duplicate raw authorization headers", async () => {
    poll(9); const c = client(); const server = createApp(config, c).listen(0);
    try {
      const port = (server.address() as { port: number }).port;
      const result = await new Promise<number>((resolve, reject) => {
        const req = http.request({ port, path: "/check", headers: ["Host", "localhost", "Authorization", "Bearer trigger-secret", "authorization", "Bearer trigger-secret"] }, res => { res.resume(); resolve(res.statusCode!); });
        req.on("error", reject); req.end();
      });
      expect(result).toBe(401); expect(fetch).not.toHaveBeenCalled(); expect(c.get).not.toHaveBeenCalled();
    } finally { server.close(); }
  });
  it("only simulates debug after authentication", async () => {
    poll(2); const c = client(); const app = createApp({ ...config, debug: true }, c);
    await request(app).get("/check").expect(401); expect(c.get).not.toHaveBeenCalled();
    await request(app).get("/check").set("Authorization", "Bearer trigger-secret").expect(200, { action: "posted-down" });
    expect(fetch).not.toHaveBeenCalled(); expect(c.post).toHaveBeenCalledTimes(1);
  });
  it("sanitizes provider and internal failures", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("trigger-secret key upstream body")));
    const c = client(); const app = createApp(config, c);
    const upstream = await request(app).get("/check?token=trigger-secret").expect(502);
    expect(upstream.body).toEqual({ error: "Upstream failure" }); expect(c.get).not.toHaveBeenCalled();
    poll(9); const bad = { get: vi.fn().mockRejectedValue(new Error("secret detail")), post: vi.fn() };
    const internal = await request(createApp(config, bad)).get("/check").set("Authorization", "Bearer trigger-secret").expect(500);
    expect(internal.body).toEqual({ error: "Internal failure" });
    expect(JSON.stringify(log.mock.calls)).not.toMatch(/trigger-secret|secret detail|upstream body|key/);
  });
  it("returns sanitized 502 for Mastodon upstream failures", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce({ ok: true, json: async () => ({ monitors: [{ status: 9 }] }) }).mockRejectedValueOnce(new Error("secret upstream body")));
    const response = await request(createApp(config)).get("/check").set("Authorization", "Bearer trigger-secret").expect(502);
    expect(response.body).toEqual({ error: "Upstream failure" });
    expect(JSON.stringify(log.mock.calls)).not.toMatch(/secret|upstream body/);
    expect(fetch).toHaveBeenCalledTimes(2);
  });
  it("uploads optional media and preserves hashtag", async () => {
    const c = client(); await postStatus(c, "down", { ...config, image: true, pathDown: "img/down.png", hashtag: "status" });
    expect(c.post.mock.calls[0][0]).toBe("media"); expect(c.post.mock.calls[0][1].file.path).toBe("img/down.png");
    expect(c.post.mock.calls[1]).toEqual(["statuses", { status: "#status is down", media_ids: ["media-id"] }]);
    c.post.mock.calls[0][1].file.destroy();
  });
});
