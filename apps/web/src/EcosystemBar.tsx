import { useEffect, useState } from "react";
import { type EcosystemSibling, fetchEcosystemStatus } from "./api";

const POLL_MS = 30_000;
const SIBLINGS = ["tanuki", "kame"] as const;
const DEFAULT_LINKS: Record<(typeof SIBLINGS)[number], string> = {
  tanuki: "http://tanuki.hana-server",
  kame: "http://kame.hana-server",
};
type Siblings = Record<(typeof SIBLINGS)[number], EcosystemSibling>;

type Dot = "up" | "down" | "unknown";

function Item(props: { name: string; href?: string; dot: Dot; current?: boolean }) {
  return (
    <li>
      <a
        className="eco-link"
        href={props.href}
        aria-current={props.current ? "page" : undefined}
      >
        <span
          className="eco-dot"
          data-state={props.dot}
          role="img"
          aria-label={props.dot === "unknown" ? "checking" : props.dot}
        />
        {props.name}
      </a>
    </li>
  );
}

export function EcosystemBar() {
  const [siblings, setSiblings] = useState<Siblings | null>(null);

  useEffect(() => {
    let cancelled = false;
    const poll = () =>
      fetchEcosystemStatus()
        .then((r) => !cancelled && setSiblings(r.siblings))
        .catch(
          () =>
            !cancelled &&
            setSiblings((s) =>
              s && {
                tanuki: { ...s.tanuki, up: false },
                kame: { ...s.kame, up: false },
              },
            ),
        );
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
        <Item name="risu" href="/" dot="up" current />
        {SIBLINGS.map((name) => {
          const s = siblings?.[name];
          return (
            <Item
              key={name}
              name={name}
              href={s?.link ?? DEFAULT_LINKS[name]}
              dot={s ? (s.up ? "up" : "down") : "unknown"}
            />
          );
        })}
      </ul>
    </nav>
  );
}
