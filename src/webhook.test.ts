import request from "supertest";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createApp } from "./app";
import { loadConfig } from "./config";

const shared = { INSTANCE: "https://example.social", APP_NAME: "Uptodon", SECRET: "secret", TRIGGER_SECRET: "trigger-secret", UP_MSG: "is up again", DOWN_MSG: "is down", DEBUG: "true" };
const configFor = (provider: "webhook" | "uptimekuma") => loadConfig({ ...shared, PROVIDER: provider, ...(provider === "uptimekuma" ? { KUMA_MONITOR_ID: "42" } : {}) });
const kuma = (status: unknown) => ({ heartbeat: { status, msg: "untrusted sender text" }, monitor: { id: 42, name: "untrusted monitor" } });
const mastodon = () => ({ get: vi.fn().mockResolvedValueOnce({ data: { id: "123" } }).mockResolvedValueOnce({ data: [] }), post: vi.fn().mockResolvedValue({ data: {} }) });
const noCalls = (c: ReturnType<typeof mastodon>, fetchMock: ReturnType<typeof vi.fn>) => { expect(fetchMock).not.toHaveBeenCalled(); expect(c.get).not.toHaveBeenCalled(); expect(c.post).not.toHaveBeenCalled(); };
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe.each(["webhook", "uptimekuma"] as const)("%s webhook", provider => {
  const valid = () => provider === "webhook" ? { status: "down" } : kuma(0);
  it("requires authentication before parsing and supports bearer and query credentials", async () => {
    const fetchMock = vi.fn(); vi.stubGlobal("fetch", fetchMock); const c = mastodon(); const app = createApp(configFor(provider), c);
    for (const suffix of ["", "?token=wrong", "?token=trigger-secret&token=trigger-secret"]) {
      await request(app).post(`/webhook${suffix}`).set("Content-Type", "application/json").send("{").expect(401);
    }
    await request(app).post("/webhook").set("Authorization", "Bearer wrong").send(valid()).expect(401);
    await request(app).post("/webhook?token=trigger-secret").set("Authorization", "Bearer trigger-secret").send(valid()).expect(401);
    noCalls(c, fetchMock);
    await request(app).post("/webhook?token=trigger-secret").send(provider === "webhook" ? { status: "up" } : kuma(1)).expect(200, { action: "noop" });
    expect(fetchMock).not.toHaveBeenCalled(); expect(c.post).not.toHaveBeenCalled();
  });
  it("rejects malformed, oversized and non-JSON bodies without calls", async () => {
    const fetchMock = vi.fn(); vi.stubGlobal("fetch", fetchMock); const c = mastodon(); const app = createApp(configFor(provider), c);
    const auth = "Bearer trigger-secret";
    await request(app).post("/webhook").set("Authorization", auth).set("Content-Type", "text/plain").send("{} ").expect(415);
    await request(app).post("/webhook").set("Authorization", auth).set("Content-Type", "application/json; charset=iso-8859-1").send("{}").expect(415);
    await request(app).post("/webhook").set("Authorization", auth).set("Content-Type", "application/json").set("Content-Encoding", "unsupported").send("{}").expect(415);
    await request(app).post("/webhook").set("Authorization", auth).set("Content-Type", "application/json").send("{").expect(400);
    await request(app).post("/webhook").set("Authorization", auth).set("Content-Type", "application/json").send(JSON.stringify({ padding: "x".repeat(65536) })).expect(413);
    noCalls(c, fetchMock);
  });
  it("posts only down and recovery for sequential down/down/up, without polling or DEBUG overrides", async () => {
    const fetchMock = vi.fn(); vi.stubGlobal("fetch", fetchMock);
    const history: { content: string }[] = [];
    const c = { get: vi.fn(async (path: string) => ({ data: path === "accounts/verify_credentials" ? { id: "123" } : [...history] })), post: vi.fn(async (_path: string, body: { status: string }) => { history.unshift({ content: body.status }); return { data: {} }; }) };
    const app = createApp(configFor(provider), c);
    for (const [status, action] of [["down", "posted-down"], ["down", "noop"], ["up", "posted-up"]] as const) {
      const payload = provider === "webhook" ? { status, message: "untrusted sender text" } : kuma(status === "down" ? 0 : 1);
      await request(app).post("/webhook").set("Authorization", "Bearer trigger-secret").send(payload).expect(200, { action });
    }
    expect(c.post.mock.calls).toEqual([["statuses", { status: "is down" }], ["statuses", { status: "is up again" }]]);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("generic webhook validation", () => {
  it.each([null, {}, { status: null }, { status: 0 }, { status: "unknown" }, { status: "UP" }, { status: ["up"] }])("rejects invalid event %j", async body => {
    const fetchMock = vi.fn(); vi.stubGlobal("fetch", fetchMock); const c = mastodon();
    await request(createApp(configFor("webhook"), c)).post("/webhook").set("Authorization", "Bearer trigger-secret").set("Content-Type", "application/json").send(JSON.stringify(body)).expect(400);
    noCalls(c, fetchMock);
  });
});

describe("native Kuma webhook validation", () => {
  it("requires a monitor ID only for Kuma", () => {
    expect(() => configFor("webhook")).not.toThrow();
    expect(() => loadConfig({ ...shared, PROVIDER: "uptimekuma" })).toThrow(/KUMA_MONITOR_ID/);
    expect(() => configFor("uptimekuma")).not.toThrow();
  });
  it.each([{}, { heartbeat: { status: 0 } }, { heartbeat: { status: 0 }, monitor: {} }, { heartbeat: { status: 0 }, monitor: { id: 43 } }, { heartbeat: { status: 0 }, monitor: { id: null } }, { heartbeat: null, monitor: { id: 42 } }, { heartbeat: { status: "0" }, monitor: { id: 42 } }, kuma(4), kuma(-1), kuma(null)])("rejects invalid native event %j", async body => {
    const fetchMock = vi.fn(); vi.stubGlobal("fetch", fetchMock); const c = mastodon();
    await request(createApp(configFor("uptimekuma"), c)).post("/webhook").set("Authorization", "Bearer trigger-secret").send(body).expect(400);
    noCalls(c, fetchMock);
  });
  it.each([{ heartbeat: null, monitor: null }, kuma(2), kuma(3)])("ignores test and intermediate events %j", async body => {
    const fetchMock = vi.fn(); vi.stubGlobal("fetch", fetchMock); const c = mastodon();
    await request(createApp(configFor("uptimekuma"), c)).post("/webhook").set("Authorization", "Bearer trigger-secret").send(body).expect(200, { action: "noop" });
    noCalls(c, fetchMock);
  });
  it("accepts string monitor IDs after conversion", async () => {
    const fetchMock = vi.fn(); vi.stubGlobal("fetch", fetchMock); const c = mastodon();
    await request(createApp(configFor("uptimekuma"), c)).post("/webhook").set("Authorization", "Bearer trigger-secret").send({ heartbeat: { status: 0 }, monitor: { id: "42" } }).expect(200, { action: "posted-down" });
    expect(c.post).toHaveBeenCalledWith("statuses", { status: "is down" }); expect(fetchMock).not.toHaveBeenCalled();
  });
});
