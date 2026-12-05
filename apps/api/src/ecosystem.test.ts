import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it } from "vitest";
import { createEcosystemApp, loadSiblings } from "./ecosystem.js";

const servers: Server[] = [];

async function listen(handler: Parameters<typeof createServer>[1]): Promise<string> {
  const s = createServer(handler);
  servers.push(s);
  await new Promise<void>((r) => s.listen(0, "127.0.0.1", r));
  return `http://127.0.0.1:${(s.address() as AddressInfo).port}`;
}

async function deadUrl(): Promise<string> {
  const s = createServer();
  await new Promise<void>((r) => s.listen(0, "127.0.0.1", r));
  const url = `http://127.0.0.1:${(s.address() as AddressInfo).port}`;
  await new Promise((r) => s.close(r));
  return url;
}

afterEach(async () => {
  await Promise.all(servers.splice(0).map((s) => new Promise((r) => s.close(r))));
});

describe("/api/ecosystem-status", () => {
  it("reports a healthy sibling up and an unreachable one down", async () => {
    const hits: string[] = [];
    const up = await listen((req, res) => {
      hits.push(`${req.method} ${req.url}`);
      res.end('{"ok":true}');
    });
    const down = await deadUrl();
    const app = createEcosystemApp({
      siblings: [
        { id: "tanuki", name: "tanuki", url: up },
        { id: "kame", name: "kame", url: down },
      ],
    });
    const res = await app.request("/api/ecosystem-status");
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.apps).toEqual([
      { id: "tanuki", name: "tanuki", url: up, up: true },
      { id: "kame", name: "kame", url: down, up: false },
    ]);
    expect(hits).toEqual(["GET /api/health"]);
  });

  it("treats a non-2xx health response as down", async () => {
    const sick = await listen((_req, res) => {
      res.statusCode = 503;
      res.end("no");
    });
    const app = createEcosystemApp({ siblings: [{ id: "a", name: "a", url: sick }] });
    const body = await (await app.request("/api/ecosystem-status")).json();
    expect(body.apps[0].up).toBe(false);
  });

  it("marks a hanging sibling down within the timeout and still answers", async () => {
    const hang = await listen(() => {});
    const app = createEcosystemApp({
      siblings: [{ id: "a", name: "a", url: hang }],
      timeoutMs: 200,
    });
    const t = Date.now();
    const res = await app.request("/api/ecosystem-status");
    expect(Date.now() - t).toBeLessThan(1500);
    expect((await res.json()).apps[0].up).toBe(false);
  });
});

describe("loadSiblings", () => {
  it("defaults to the hana-server names", () => {
    expect(loadSiblings({}).map((s) => [s.id, s.url])).toEqual([
      ["risu", "http://risu.hana-server"],
      ["tanuki", "http://tanuki.hana-server"],
      ["kame", "http://kame.hana-server"],
    ]);
  });
  it("takes overrides from env and strips trailing slashes", () => {
    const s = loadSiblings({ KAME_URL: "http://127.0.0.1:9000/", TANUKI_URL: "" });
    expect(s.find((x) => x.id === "kame")?.url).toBe("http://127.0.0.1:9000");
    expect(s.find((x) => x.id === "tanuki")?.url).toBe("http://tanuki.hana-server");
  });
});
