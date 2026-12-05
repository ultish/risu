# risu-web

## Sub-features

- Ecosystem nav bar: a top bar above the app header with Risu branding and links to risu, tanuki and kame. Each sibling has a dot driven by `GET /api/ecosystem-status`: green `up`, red `down`, neutral `unknown`.

## How to get to it (user POV)

Open the web app. The nav is the first thing on the page. Link targets for tanuki and kame come from the `url` field of the endpoint; a sibling that is not configured has no link target and an `unknown` dot. The risu link points at `/`. Status is fetched after first paint and refreshed every 30 s, only from the same-origin `/api/ecosystem-status` (never Yahoo or any other host).

Each nav entry is an element with `data-ecosystem-app="risu|tanuki|kame"` that contains a dot with `data-status="up|down|unknown"`.

## Driving it

`yagura evidence run --page risu-web -- .claude/skills/verify-risu/scripts/drive-web.sh`

Needs Node 22 and Google Chrome (override with `CHROME`). The script starts a stub sibling, the API via `with-api.sh`, and Vite on a free port (its `/api` proxy follows `RISU_API_URL`), then dumps the rendered DOM with headless Chrome and checks:

1. `TANUKI_URL` = stub, `KAME_URL` = closed port: tanuki `up` with `href=<stub>`, kame `down` with `href=<closed url>`, risu link `/`, app header and tab bar still present.
2. Neither configured: all three links still render; tanuki and kame `unknown`.
3. Endpoint fails (proxy to a closed port): nav still renders, siblings `unknown`, app header and tabs present.
4. The stub saw only `/api/health` probes.
5. `pnpm --filter @risu/web test` passes (periodic refresh, failure recovery, only `/api/ecosystem-status` is fetched).
6. CHANGELOG `[Unreleased]` mentions the nav bar.

## Gotchas

- Before the nav exists the DOM has no `data-ecosystem-app`, so step 1 fails: the expected failure on the base.
- Chrome's `--virtual-time-budget` makes the dump wait for the first fetch; it does not wait the real 30 s poll interval.
