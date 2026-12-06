import { Hono } from "hono";

const SIBLINGS = ["tanuki", "kame"] as const;
/** Probe defaults are hana's loopback ports: a container cannot resolve the *.hana-server LAN names. */
const DEFAULT_URLS = {
  tanuki: "http://127.0.0.1:8790",
  kame: "http://127.0.0.1:8791",
} as const;
/** Browser-facing link defaults: the LAN names Caddy serves. Never the loopback probe URLs. */
const DEFAULT_LINKS = {
  tanuki: "http://tanuki.hana-server",
  kame: "http://kame.hana-server",
} as const;
const DEFAULT_HEALTH_PATH = "/api/health";
const DEFAULT_TIMEOUT_MS = 1500;

/** Same shape as tanuki's and kame's /api/ecosystem-status. Risu answering means risu is up. */
export type EcosystemStatus = Record<"risu" | (typeof SIBLINGS)[number], "up" | "down">;

type Env = Record<string, string | undefined>;

function timeoutMs(env: Env): number {
  const n = Number(env.ECOSYSTEM_PROBE_TIMEOUT_MS);
  return Number.isFinite(n) && n > 0 ? n : DEFAULT_TIMEOUT_MS;
}

async function probe(base: string, path: string, ms: number): Promise<boolean> {
  try {
    const url = `${base.replace(/\/+$/, "")}/${path.replace(/^\/+/, "")}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(ms) });
    await res.body?.cancel();
    return res.ok;
  } catch {
    return false;
  }
}

/** Probes each sibling's health endpoint once, in parallel. Never throws. */
export async function probeEcosystem(env: Env = process.env): Promise<EcosystemStatus> {
  const ms = timeoutMs(env);
  const [tanuki, kame] = await Promise.all(
    SIBLINGS.map((name) => {
      const key = name.toUpperCase();
      const url = env[`${key}_URL`]?.trim() || DEFAULT_URLS[name];
      const path = env[`${key}_HEALTH_PATH`]?.trim() || DEFAULT_HEALTH_PATH;
      return probe(url, path, ms);
    }),
  );
  const word = (up: boolean) => (up ? "up" : "down");
  return { risu: "up", tanuki: word(tanuki), kame: word(kame) };
}

/** Browser link per sibling (TANUKI_LINK_URL / KAME_LINK_URL), separate from the status shape. */
export function ecosystemLinks(env: Env = process.env): Record<(typeof SIBLINGS)[number], string> {
  const link = (name: (typeof SIBLINGS)[number]) =>
    env[`${name.toUpperCase()}_LINK_URL`]?.trim() || DEFAULT_LINKS[name];
  return { tanuki: link("tanuki"), kame: link("kame") };
}

/** The route as its own app so it can be served by index.ts and exercised without the DB. */
export function createEcosystemApp(env: Env = process.env) {
  const app = new Hono();
  app.get("/api/ecosystem-status", async (c) => c.json(await probeEcosystem(env)));
  app.get("/api/ecosystem-links", (c) => c.json(ecosystemLinks(env)));
  return app;
}
