import { Hono } from "hono";

export type Sibling = { id: string; name: string; url: string };
export type SiblingStatus = Sibling & { up: boolean };

const DEFAULTS: Sibling[] = [
  { id: "risu", name: "risu", url: "http://risu.hana-server" },
  { id: "tanuki", name: "tanuki", url: "http://tanuki.hana-server" },
  { id: "kame", name: "kame", url: "http://kame.hana-server" },
];

/** Base URLs come from RISU_URL / TANUKI_URL / KAME_URL; blank falls back to the default. */
export function loadSiblings(env: NodeJS.ProcessEnv = process.env): Sibling[] {
  return DEFAULTS.map((s) => {
    const raw = env[`${s.id.toUpperCase()}_URL`]?.trim();
    return { ...s, url: (raw || s.url).replace(/\/+$/, "") };
  });
}

async function probe(s: Sibling, timeoutMs: number): Promise<SiblingStatus> {
  try {
    const res = await fetch(`${s.url}/api/health`, {
      method: "GET",
      signal: AbortSignal.timeout(timeoutMs),
    });
    await res.body?.cancel();
    return { ...s, up: res.ok };
  } catch {
    return { ...s, up: false };
  }
}

/** Read-only: GETs each sibling's /api/health; never throws, a down sibling is just `up: false`. */
export function createEcosystemApp(opts: { siblings?: Sibling[]; timeoutMs?: number } = {}) {
  const siblings = opts.siblings ?? loadSiblings();
  const timeoutMs = opts.timeoutMs ?? 1500;
  const app = new Hono();
  app.get("/api/ecosystem-status", async (c) => {
    const apps = await Promise.all(siblings.map((s) => probe(s, timeoutMs)));
    c.header("Cache-Control", "no-store");
    return c.json({ apps });
  });
  return app;
}
