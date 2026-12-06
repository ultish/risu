# risu-api

## Sub-features

- `GET /api/ecosystem-status`: probes the health endpoints of sibling apps tanuki and kame, read per request, with a short timeout.

## How to get to it (user POV)

A client (the ecosystem nav bar, later) calls `GET /api/ecosystem-status`. Config is env only:

| Variable | Meaning |
|---|---|
| `TANUKI_URL`, `KAME_URL` | Sibling **probe** base URL, used server-side. Unset or empty uses hana's loopback `http://127.0.0.1:8790` / `http://127.0.0.1:8791` (the `*.hana-server` names do not resolve inside the container). Browser links are not configured here. |
| `TANUKI_LINK_URL`, `KAME_LINK_URL` | Browser-facing link, served by `GET /api/ecosystem-links` as `{"tanuki":url,"kame":url}`; default `http://tanuki.hana-server` / `http://kame.hana-server`. Independent of `*_URL`. |
| `TANUKI_HEALTH_PATH`, `KAME_HEALTH_PATH` | Health path, default `/api/health`. |
| `ECOSYSTEM_PROBE_TIMEOUT_MS` | Per-probe timeout, default 1500. |

## Driving it with curl

`yagura evidence run --page risu-api -- .claude/skills/verify-risu/scripts/drive-ecosystem.sh`

The script starts a stub sibling (200 on `/api/health`, hangs on `/slow`), starts the API with `scripts/with-api.sh`, and checks with `curl -f`:

1. Both URLs at the stub: status 200, body exactly `{"risu":"up","tanuki":"up","kame":"up"}`.
2. `TANUKI_URL` at a closed port and `KAME_HEALTH_PATH=/slow`: status 200, returned within 4 s, body exactly `{"risu":"up","tanuki":"down","kame":"down"}`.
3. `TANUKI_URL` unset and `KAME_URL` empty: status 200, keys `risu,tanuki,kame` (`risu` up; siblings up/down depending on whether 8790/8791 answer where you run), and the stub saw no request.
4. `/api/health` still returns 200 in every scenario.

Response shape (same as tanuki and kame): `{"risu":"up","tanuki":"up|down","kame":"up|down"}`.

## Gotchas

- Docs: env var names must appear in README and CHANGELOG `[Unreleased]`; the script greps for them.
- Before the route exists the API answers 404, so `curl -f` fails: that is the expected failure on the base.
