import http from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { probeEcosystem } from "./ecosystem.js";

let server: http.Server;
let base: string;
const hits: string[] = [];

beforeAll(async () => {
  server = http.createServer((req, res) => {
    hits.push(req.url ?? "");
    if (req.url === "/slow") return;
    if (req.url === "/broken") {
      res.statusCode = 500;
    }
    res.end("{}");
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => {
  server.closeAllConnections();
  server.close();
});

describe("probeEcosystem", () => {
  it("reports configured siblings answering 200 as up, using /api/health by default", async () => {
    hits.length = 0;
    const r = await probeEcosystem({ TANUKI_URL: base, KAME_URL: `${base}/` });
    expect(r.siblings.tanuki).toMatchObject({ url: base, up: true });
    expect(r.siblings.kame).toMatchObject({ url: `${base}/`, up: true });
    expect(hits).toEqual(["/api/health", "/api/health"]);
  });

  it("honours the health path override and treats non-2xx as down", async () => {
    const r = await probeEcosystem({
      TANUKI_URL: base,
      TANUKI_HEALTH_PATH: "/broken",
      KAME_URL: base,
      KAME_HEALTH_PATH: "ok",
    });
    expect(r.siblings.tanuki.up).toBe(false);
    expect(r.siblings.kame.up).toBe(true);
  });

  it("reports unreachable and slow siblings as down within the timeout", async () => {
    const t0 = Date.now();
    const r = await probeEcosystem({
      TANUKI_URL: "http://127.0.0.1:1",
      KAME_URL: base,
      KAME_HEALTH_PATH: "/slow",
      ECOSYSTEM_PROBE_TIMEOUT_MS: "300",
    });
    expect(r.siblings.tanuki).toMatchObject({ url: "http://127.0.0.1:1", up: false });
    expect(r.siblings.kame.up).toBe(false);
    expect(Date.now() - t0).toBeLessThan(1500);
  });

  it("falls back to the hana-server default URL when unset or blank", async () => {
    const r = await probeEcosystem({ KAME_URL: "  ", ECOSYSTEM_PROBE_TIMEOUT_MS: "50" });
    expect(r.siblings.tanuki.url).toBe("http://tanuki.hana-server");
    expect(r.siblings.kame.url).toBe("http://kame.hana-server");
  });

  it("treats a malformed URL as down without throwing", async () => {
    const r = await probeEcosystem({ TANUKI_URL: "not a url" });
    expect(r.siblings.tanuki).toMatchObject({ url: "not a url", up: false });
  });
});

describe("GET /api/ecosystem-status", () => {
  it("answers 200 over the route with one sibling up and one down", async () => {
    const { createEcosystemApp } = await import("./ecosystem.js");
    const app = createEcosystemApp({
      TANUKI_URL: base,
      KAME_URL: "http://127.0.0.1:1",
      ECOSYSTEM_PROBE_TIMEOUT_MS: "500",
    });
    const res = await app.request("/api/ecosystem-status");
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.siblings.tanuki).toMatchObject({ up: true });
    expect(body.siblings.kame).toMatchObject({ up: false });
  });
});

describe("link URL", () => {
  it("defaults to the hana-server name even when the probe URL is loopback", async () => {
    const r = await probeEcosystem({ TANUKI_URL: "http://127.0.0.1:1", ECOSYSTEM_PROBE_TIMEOUT_MS: "50" });
    expect(r.siblings.tanuki.url).toBe("http://127.0.0.1:1");
    expect(r.siblings.tanuki.link).toBe("http://tanuki.hana-server");
  });
  it("uses TANUKI_LINK_URL / KAME_LINK_URL when set", async () => {
    const r = await probeEcosystem({
      TANUKI_URL: "http://127.0.0.1:1",
      TANUKI_LINK_URL: "http://hana-server.taile9bee4.ts.net:8790",
      KAME_URL: "http://127.0.0.1:1",
      ECOSYSTEM_PROBE_TIMEOUT_MS: "50",
    });
    expect(r.siblings.tanuki.link).toBe("http://hana-server.taile9bee4.ts.net:8790");
    expect(r.siblings.kame.link).toBe("http://kame.hana-server");
  });
});
