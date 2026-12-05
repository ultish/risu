#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../../../.." && pwd)"
TMP="$(mktemp -d)"
PORT="$(node -e 'const s=require("net").createServer().listen(0,()=>{console.log(s.address().port);s.close()})')"
cd "$ROOT"
PORT=$PORT YIELDS_DB_PATH="$TMP/y.db" HOSTNAME=127.0.0.1 pnpm --filter @risu/api exec tsx src/index.ts >"$TMP/api.log" 2>&1 &
PID=$!
cleanup() { pkill -P $PID 2>/dev/null || true; kill $PID 2>/dev/null || true; rm -rf "$TMP"; }
trap cleanup EXIT
for i in $(seq 1 60); do curl -sf "http://127.0.0.1:$PORT/api/health" >/dev/null 2>&1 && break; sleep 0.5; done
curl -sf "http://127.0.0.1:$PORT/api/health" >/dev/null || { cat "$TMP/api.log"; exit 1; }
export API="http://127.0.0.1:$PORT"
"$@"
