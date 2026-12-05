const SIBLINGS = ["tanuki", "kame"] as const;
const DEFAULT_URLS = {
  tanuki: "http://tanuki.hana-server",
  kame: "http://kame.hana-server",
} as const;
const DEFAULT_HEALTH_PATH = "/api/health";
const DEFAULT_TIMEOUT_MS = 1500;

export type SiblingStatus = {
  url: string;
  up: boolean;
};

export type EcosystemStatus = {
  siblings: Record<(typeof SIBLINGS)[number], SiblingStatus>;
};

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

/** Probes each configured sibling's health endpoint once, in parallel. Never throws. */
export async function probeEcosystem(env: Env = process.env): Promise<EcosystemStatus> {
  const ms = timeoutMs(env);
  const entries = await Promise.all(
    SIBLINGS.map(async (name): Promise<[string, SiblingStatus]> => {
      const key = name.toUpperCase();
      const url = env[`${key}_URL`]?.trim() || DEFAULT_URLS[name];
      const path = env[`${key}_HEALTH_PATH`]?.trim() || DEFAULT_HEALTH_PATH;
      return [name, { url, up: await probe(url, path, ms) }];
    }),
  );
  return { siblings: Object.fromEntries(entries) as EcosystemStatus["siblings"] };
}
