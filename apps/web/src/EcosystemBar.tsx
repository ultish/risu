import { useEffect, useState } from "react";
import { type EcosystemApp, fetchEcosystemStatus } from "./api";

const POLL_MS = 30_000;
const CURRENT = "risu";

export function EcosystemBar() {
  const [apps, setApps] = useState<EcosystemApp[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    const poll = () =>
      fetchEcosystemStatus()
        .then((r) => !cancelled && setApps(r.apps))
        .catch(() => !cancelled && setApps((a) => a?.map((x) => ({ ...x, up: false })) ?? null));
    void poll();
    const id = window.setInterval(poll, POLL_MS);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, []);

  return (
    <nav className="eco-bar" aria-label="Hana apps">
      <span className="eco-brand">hana</span>
      <ul className="eco-links">
        {(apps ?? [{ id: "risu", name: "risu", url: "/", up: true }, { id: "tanuki", name: "tanuki", url: "", up: false }, { id: "kame", name: "kame", url: "", up: false }].map((a) => ({ ...a, unknown: true }))).map((a) => {
          const unknown = "unknown" in a;
          const current = a.id === CURRENT;
          return (
            <li key={a.id}>
              <a
                className="eco-link"
                href={a.url || undefined}
                aria-current={current ? "page" : undefined}
              >
                <span
                  className="eco-dot"
                  data-state={unknown ? "unknown" : a.up ? "up" : "down"}
                  role="img"
                  aria-label={unknown ? "checking" : a.up ? "up" : "down"}
                />
                {a.name}
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
