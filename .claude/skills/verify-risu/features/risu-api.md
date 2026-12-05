# risu-api

## Sub-features

- `GET /api/ecosystem-status`: probes the health endpoints of sibling apps tanuki and kame, read per request, with a short timeout.

## How to get to it (user POV)

A client (the ecosystem nav bar, later) calls `GET /api/ecosystem-status`. Config is env only:

| Variable | Meaning |
|---|---|
| `TANUKI_URL`, `KAME_URL` | Sibling base URL. Unset or empty uses `http://tanuki.hana-server` / `http://kame.hana-server`. |
| `TANUKI_LINK_URL`, `KAME_LINK_URL` | Browser-facing link, default the hana-server name (independent of `*_URL`). |
| `TANUKI_HEALTH_PATH`, `KAME_HEALTH_PATH` | Health path, default `/api/health`. |
| `ECOSYSTEM_PROBE_TIMEOUT_MS` | Per-probe timeout, default 1500. |

## Driving it with curl

`yagura evidence run --page risu-api -- .claude/skills/verify-risu/scripts/drive-ecosystem.sh`

The script starts a stub sibling (200 on `/api/health`, hangs on `/slow`), starts the API with `scripts/with-api.sh`, and checks with `curl -f`:

1. Both URLs at the stub: status 200, body `siblings.tanuki` and `siblings.kame` each `{url:<stub url>, up:true}`.
2. `TANUKI_URL` at a closed port and `KAME_HEALTH_PATH=/slow`: status 200, returned within 4 s, both `up:false`.
3. `TANUKI_URL` unset and `KAME_URL` empty: status 200, each reporting the default hana-server URL (`up` depends on whether that name resolves where you run), and the stub saw no request.
4. `/api/health` still returns 200 in every scenario.

Response shape: `{"siblings":{"tanuki":{"url":string,"link":string,"up":bool},"kame":{...}}}`.

## Gotchas

- Docs: env var names must appear in README and CHANGELOG `[Unreleased]`; the script greps for them.
- Before the route exists the API answers 404, so `curl -f` fails: that is the expected failure on the base.
