#!/usr/bin/env bash
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(cd "$HERE/../../../.." && pwd)"
EV="${YAGURA_EVIDENCE:-$(mktemp -d)}"; mkdir -p "$EV"
W="$(mktemp -d)"
: > "$W/stub.log"
node "$HERE/stub.mjs" "$W/stub.log" > "$W/stub.port" &
SPID=$!
trap 'kill $SPID 2>/dev/null || true; rm -rf "$W"' EXIT
for i in $(seq 1 20); do [ -s "$W/stub.port" ] && break; sleep 0.2; done
STUB="http://127.0.0.1:$(cat "$W/stub.port")"
CLOSED="http://127.0.0.1:1"

check() { # name expected-json-expr  (node script reading $EV/name.json)
  node -e "
const b=JSON.parse(require('fs').readFileSync('$EV/$1.json','utf8'));
const ok=(function(){ $2 })();
if(!ok){console.error('MISMATCH $1',JSON.stringify(b));process.exit(1)}"
}

# 1. both up
env TANUKI_URL="$STUB" KAME_URL="$STUB" "$HERE/with-api.sh" bash -c "
  curl -sf \$API/api/ecosystem-status -o '$EV/up.json'
  curl -sf \$API/api/health >/dev/null"
check up "return ['tanuki','kame'].every(k=>{const s=b.siblings[k];return s&&s.up===true&&s.url==='$STUB'})"

# 2. unreachable and slow
START=$(date +%s)
env TANUKI_URL="$CLOSED" KAME_URL="$STUB" KAME_HEALTH_PATH=/slow "$HERE/with-api.sh" bash -c "
  curl -sf -m 8 \$API/api/ecosystem-status -o '$EV/down.json'
  curl -sf \$API/api/health >/dev/null"
check down "return ['tanuki','kame'].every(k=>{const s=b.siblings[k];return s&&s.up===false})"
ELAPSED=$(( $(date +%s) - START ))
echo "scenario 2 total incl. API startup: ${ELAPSED}s"

# 3. unset / empty: default hana-server URL (not the stub)
: > "$W/stub.log"
env -u TANUKI_URL KAME_URL="" "$HERE/with-api.sh" bash -c "
  curl -sf \$API/api/ecosystem-status -o '$EV/unset.json'
  curl -sf \$API/api/health >/dev/null"
check unset "return ['tanuki','kame'].every(k=>{const s=b.siblings[k];return s&&s.up===false&&/^http:\/\/(tanuki|kame)\.hana-server$/.test(s.url)})"
[ ! -s "$W/stub.log" ] || { echo "stub was probed"; exit 1; }

# 4. docs
UNREL="$(sed -n '/^## \[Unreleased\]/,/^## \[0/p' "$ROOT/CHANGELOG.md")"
for v in TANUKI_URL KAME_URL TANUKI_HEALTH_PATH KAME_HEALTH_PATH ECOSYSTEM_PROBE_TIMEOUT_MS; do
  grep -q "$v" "$ROOT/README.md" || { echo "README missing $v"; exit 1; }
  grep -q "$v" <<<"$UNREL" || { echo "CHANGELOG missing $v"; exit 1; }
done
echo "ecosystem-status: all scenarios pass"
