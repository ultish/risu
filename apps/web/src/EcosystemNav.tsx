import { useEffect, useState } from "react";

export const ECOSYSTEM_POLL_MS = 30_000;

const SIBLINGS = ["tanuki", "kame"] as const;
type Sibling = (typeof SIBLINGS)[number];
type DotState = "up" | "down" | "unknown";
type Status = Record<Sibling, DotState>;

const DEFAULT_LINKS: Record<Sibling, string> = {
  tanuki: "http://tanuki.hana-server",
  kame: "http://kame.hana-server",
};

const UNKNOWN: Status = { tanuki: "unknown", kame: "unknown" };

function parseDot(raw: unknown): DotState {
  return raw === "up" || raw === "down" ? raw : "unknown";
}

function parseStatus(body: unknown): Status {
  if (typeof body !== "object" || body === null) return UNKNOWN;
  const b = body as Record<string, unknown>;
  return { tanuki: parseDot(b.tanuki), kame: parseDot(b.kame) };
}

type Links = Record<Sibling, string>;

function parseLinks(body: unknown): Links {
  const b = (typeof body === "object" && body !== null ? body : {}) as Record<string, unknown>;
  const pick = (name: Sibling) => {
    const v = b[name];
    return typeof v === "string" && /^https?:\/\//.test(v) ? v : DEFAULT_LINKS[name];
  };
  return { tanuki: pick("tanuki"), kame: pick("kame") };
}

async function fetchLinks(): Promise<Links> {
  try {
    const res = await fetch("/api/ecosystem-links");
    return res.ok ? parseLinks(await res.json()) : DEFAULT_LINKS;
  } catch {
    return DEFAULT_LINKS;
  }
}

async function fetchStatus(): Promise<Status> {
  try {
    const res = await fetch("/api/ecosystem-status");
    if (!res.ok) return UNKNOWN;
    return parseStatus(await res.json());
  } catch {
    return UNKNOWN;
  }
}

const DOT_CLASS: Record<DotState, string> = {
  up: "bg-emerald-400",
  down: "bg-red-500",
  unknown: "bg-gray-500",
};

function Dot({ state, name }: { state: DotState; name: string }) {
  return (
    <span
      data-status={state}
      role="img"
      aria-label={`${name} ${state}`}
      title={state}
      className={`inline-block h-2 w-2 rounded-full ${DOT_CLASS[state]}`}
    />
  );
}

const LINK_CLASS = "inline-flex items-center gap-1.5 rounded-md px-2 py-1 hover:bg-gray-800";

export function EcosystemNav() {
  const [status, setStatus] = useState<Status>(UNKNOWN);

  const [links, setLinks] = useState<Links>(DEFAULT_LINKS);

  useEffect(() => {
    let alive = true;
    void fetchLinks().then((l) => {
      if (alive) setLinks(l);
    });
    const refresh = () =>
      void fetchStatus().then((s) => {
        if (alive) setStatus(s);
      });
    refresh();
    const id = window.setInterval(refresh, ECOSYSTEM_POLL_MS);
    return () => {
      alive = false;
      window.clearInterval(id);
    };
  }, []);

  return (
    <nav
      aria-label="Ecosystem"
      className="border-b border-gray-800 bg-gray-950/80 text-sm text-gray-300"
    >
      <div className="mx-auto flex max-w-6xl items-center gap-2 px-4 py-1.5">
        <a
          href="/"
          data-ecosystem-app="risu"
          className={`${LINK_CLASS} font-semibold tracking-wide text-emerald-400/90`}
        >
          <img src="/risu-icon.png" alt="" width={18} height={18} className="h-[18px] w-[18px] rounded" />
          Risu
        </a>
        <span className="text-gray-700">|</span>
        {SIBLINGS.map((name) => {
          const state = status[name];
          const inner = (
            <>
              {name}
              <Dot state={state} name={name} />
            </>
          );
          return (
            <a key={name} href={links[name]} data-ecosystem-app={name} className={LINK_CLASS}>
              {inner}
            </a>
          );
        })}
      </div>
    </nav>
  );
}
