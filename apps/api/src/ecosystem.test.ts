import http from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createEcosystemApp, probeEcosystem } from "./ecosystem.js";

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
  it("reports siblings answering 200 as up, using /api/health by default, in the shared shape", async () => {
    hits.length = 0;
    const r = await probeEcosystem({ TANUKI_URL: base, KAME_URL: `${base}/` });
    expect(r).toEqual({ risu: "up", tanuki: "up", kame: "up" });
    expect(hits).toEqual(["/api/health", "/api/health"]);
  });

  it("honours the health path override and treats non-2xx as down", async () => {
    const r = await probeEcosystem({
      TANUKI_URL: base,
      TANUKI_HEALTH_PATH: "/broken",
      KAME_URL: base,
      KAME_HEALTH_PATH: "ok",
    });
    expect(r).toEqual({ risu: "up", tanuki: "down", kame: "up" });
  });

  it("reports unreachable and slow siblings as down within the timeout", async () => {
    const t0 = Date.now();
    const r = await probeEcosystem({
      TANUKI_URL: "http://127.0.0.1:1",
      KAME_URL: base,
      KAME_HEALTH_PATH: "/slow",
      ECOSYSTEM_PROBE_TIMEOUT_MS: "300",
    });
    expect(r).toEqual({ risu: "up", tanuki: "down", kame: "down" });
    expect(Date.now() - t0).toBeLessThan(1500);
  });

  it("treats a malformed URL as down without throwing", async () => {
    const r = await probeEcosystem({ TANUKI_URL: "not a url", KAME_URL: base });
    expect(r).toEqual({ risu: "up", tanuki: "down", kame: "up" });
  });
});

describe("default probe URLs", () => {
  async function probedUrls(env: Record<string, string | undefined>): Promise<string[]> {
    const seen: string[] = [];
    vi.stubGlobal("fetch", async (url: string) => {
      seen.push(url);
      return new Response("{}");
    });
    try {
      await probeEcosystem(env);
    } finally {
      vi.unstubAllGlobals();
    }
    return seen.sort();
  }

  it("probe hana's loopback ports, not the *.hana-server names a container cannot resolve", async () => {
    expect(await probedUrls({})).toEqual([
      "http://127.0.0.1:8790/api/health",
      "http://127.0.0.1:8791/api/health",
    ]);
  });

  it("fall back to the loopback defaults when a URL is blank", async () => {
    expect(await probedUrls({ TANUKI_URL: "  ", KAME_URL: "" })).toEqual([
      "http://127.0.0.1:8790/api/health",
      "http://127.0.0.1:8791/api/health",
    ]);
  });

  it("are overridden by TANUKI_URL / KAME_URL", async () => {
    expect(await probedUrls({ TANUKI_URL: "http://10.0.0.5:1", KAME_URL: "http://10.0.0.6:2" })).toEqual([
      "http://10.0.0.5:1/api/health",
      "http://10.0.0.6:2/api/health",
    ]);
  });
});

describe("GET /api/ecosystem-status", () => {
  it("answers 200 with exactly the shared {risu,tanuki,kame} shape, one sibling up and one down", async () => {
    const app = createEcosystemApp({
      TANUKI_URL: base,
      KAME_URL: "http://127.0.0.1:1",
      ECOSYSTEM_PROBE_TIMEOUT_MS: "500",
    });
    const res = await app.request("/api/ecosystem-status");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ risu: "up", tanuki: "up", kame: "down" });
  });
});

describe("GET /api/ecosystem-links", () => {
  it("defaults to the *.hana-server names", async () => {
    const res = await createEcosystemApp({}).request("/api/ecosystem-links");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      tanuki: "http://tanuki.hana-server",
      kame: "http://kame.hana-server",
    });
  });

  it("uses TANUKI_LINK_URL / KAME_LINK_URL, e.g. Tailscale host:port, independent of the probe URL", async () => {
    const app = createEcosystemApp({
      TANUKI_URL: "http://127.0.0.1:8790",
      TANUKI_LINK_URL: "http://hana-server.taile9bee4.ts.net:8790",
      KAME_LINK_URL: "  ",
    });
    expect(await (await app.request("/api/ecosystem-links")).json()).toEqual({
      tanuki: "http://hana-server.taile9bee4.ts.net:8790",
      kame: "http://kame.hana-server",
    });
  });
});
