---
name: verify-risu
description: Drive the Risu API (Hono, apps/api) the way a client does, with curl against a locally started server on a free port and a temp SQLite DB. Use to prove API routes such as /api/health and /api/ecosystem-status.
---

# Verify Risu

Needs Node 22 (`.nvmrc`) on PATH: better-sqlite3 is a native module and fails with NODE_MODULE_VERSION errors on other majors (fix: `prebuild-install` inside the package, or reinstall under Node 22).

Surface: the HTTP API in `apps/api` (the web UI is separate). Features are listed in `features/README.md`.

## Launch

`scripts/with-api.sh <command...>` picks a free port, makes a temp dir for the DB, starts `pnpm --filter @risu/api exec tsx src/index.ts` from the repo root, waits until `/api/health` answers, exports `API=http://127.0.0.1:<port>`, runs the command, then kills only the process it started and deletes the temp dir. Any env vars set before it are passed to the API. Requires `pnpm install` once and `pnpm --filter @risu/core build` (the API imports core's dist).

## Doctor

`curl -sf $API/api/health` returns `{"ok":true,"service":"yields-api",...}`. Check `dbPath` is under the temp dir, so you never touch `data/yields.db`.

## Drive

Each feature page has a script under `scripts/` that exits non-zero on any difference. Run it through `yagura evidence run --page <page> -- scripts/<script>`.

## Evidence

Scripts write the response bodies they compare to `$YAGURA_EVIDENCE` (or `/tmp` if unset). Never write into the checkout.

## Cleanup

`with-api.sh` cleans up on exit (trap). The stub servers in `scripts/stub.mjs` are killed by the drive script that started them.

## Isolation

Ports are chosen free per run; the DB is a temp dir. Two drives can run side by side.
