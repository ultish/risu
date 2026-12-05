import { useEffect, useState } from "react";

export const ECOSYSTEM_POLL_MS = 30_000;

const SIBLINGS = ["tanuki", "kame"] as const;
type Sibling = (typeof SIBLINGS)[number];
type DotState = "up" | "down" | "unknown";
type Entry = { state: DotState; href: string | null };
type Status = Record<Sibling, Entry>;

const UNKNOWN: Status = {
  tanuki: { state: "unknown", href: null },
  kame: { state: "unknown", href: null },
};

function parseEntry(raw: unknown): Entry {
  if (typeof raw !== "object" || raw === null) return { state: "unknown", href: null };
  const { configured, url, up } = raw as Record<string, unknown>;
  const href = typeof url === "string" && url !== "" ? url : null;
  if (configured !== true) return { state: "unknown", href };
  return { state: up === true ? "up" : "down", href };
}

function parseStatus(body: unknown): Status {
  const siblings = (body as { siblings?: Record<string, unknown> } | null)?.siblings;
  if (typeof siblings !== "object" || siblings === null) return UNKNOWN;
  return { tanuki: parseEntry(siblings.tanuki), kame: parseEntry(siblings.kame) };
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

  useEffect(() => {
    let alive = true;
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
          const { state, href } = status[name];
          const inner = (
            <>
              {name}
              <Dot state={state} name={name} />
            </>
          );
          return href ? (
            <a key={name} href={href} data-ecosystem-app={name} className={LINK_CLASS}>
              {inner}
            </a>
          ) : (
            <span key={name} data-ecosystem-app={name} className={`${LINK_CLASS} text-gray-500`}>
              {inner}
            </span>
          );
        })}
      </div>
    </nav>
  );
}
