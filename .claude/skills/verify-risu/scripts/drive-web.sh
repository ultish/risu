#!/usr/bin/env bash
# Drives the web nav in headless Chrome against a real API and stub siblings.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(cd "$HERE/../../../.." && pwd)"
EV="${YAGURA_EVIDENCE:-$(mktemp -d)}"; mkdir -p "$EV"
CHROME="${CHROME:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}"
(cd "$ROOT" && pnpm install --frozen-lockfile >/dev/null && pnpm --filter @risu/core build >/dev/null)
W="$(mktemp -d)"
: > "$W/stub.log"
node "$HERE/stub.mjs" "$W/stub.log" > "$W/stub.port" &
PIDS=($!)
trap 'for p in "${PIDS[@]}"; do pkill -P $p 2>/dev/null || true; kill $p 2>/dev/null || true; done; rm -rf "$W"' EXIT
for i in $(seq 1 20); do [ -s "$W/stub.port" ] && break; sleep 0.2; done
STUB="http://127.0.0.1:$(cat "$W/stub.port")"
CLOSED="http://127.0.0.1:1"

freeport() { node -e 'const s=require("net").createServer().listen(0,()=>{console.log(s.address().port);s.close()})'; }

# dom NAME API_URL_FOR_VITE : starts vite proxying /api to API_URL, dumps the DOM to $EV/NAME.html
dom() {
  local name="$1" api="$2" port; port="$(freeport)"
  (cd "$ROOT" && RISU_API_URL="$api" pnpm --filter @risu/web exec vite --port "$port" --strictPort --host 127.0.0.1 >"$W/vite-$name.log" 2>&1) &
  local vp=$!; PIDS+=($vp)
  for i in $(seq 1 60); do curl -sf "http://127.0.0.1:$port/" >/dev/null 2>&1 && break; sleep 0.5; done
  curl -sf "http://127.0.0.1:$port/" >/dev/null || { cat "$W/vite-$name.log"; return 1; }
  "$CHROME" --headless=new --disable-gpu --no-sandbox --user-data-dir="$W/chrome-$name" \
    --virtual-time-budget=8000 --dump-dom "http://127.0.0.1:$port/" >"$EV/$name.html" 2>/dev/null
  pkill -P $vp 2>/dev/null || true; kill $vp 2>/dev/null || true
}

# expect NAME APP STATUS [HREF|-]
expect() {
  local f="$EV/$1.html" app="$2" status="$3" href="${4:-}"
  node -e '
const [f,app,status,href]=process.argv.slice(1);
const h=require("fs").readFileSync(f,"utf8");
const m=h.match(new RegExp("<(?:a|span)[^>]*data-ecosystem-app=\""+app+"\"[^>]*>[\\s\\S]*?</(?:a|span)>"));
if(!m){console.error("MISSING link for "+app+" in "+f);process.exit(1)}
if(status!=="-"&&!m[0].includes("data-status=\""+status+"\"")){console.error("WRONG status for "+app+": "+m[0]);process.exit(1)}
if(href&&href!=="-"&&!m[0].includes("href=\""+href+"\"")){console.error("WRONG href for "+app+": "+m[0]);process.exit(1)}
' "$f" "$app" "$status" "$href"
}
header_intact() { grep -q "RISU" "$EV/$1.html" && grep -q "<nav" "$EV/$1.html" || { echo "app header/tabs missing in $1"; exit 1; }; }

export -f dom freeport
export EV W CHROME ROOT HERE STUB CLOSED
PIDS_FILE="$W/pids"

run_dom() { # run_dom NAME : API env already set by caller; dumps via with-api.sh
  "$HERE/with-api.sh" bash -c "dom $1 \$API"
}

# 1. tanuki up (stub), kame down (closed port), configured links
TANUKI_URL="$STUB" KAME_URL="$CLOSED" TANUKI_LINK_URL="http://tanuki.example:8790" KAME_LINK_URL="http://kame.example:8791" run_dom mixed
expect mixed risu - "/"
expect mixed tanuki up "http://tanuki.example:8790"
expect mixed kame down "http://kame.example:8791"
header_intact mixed

# 2. nothing set: default hana-server links (dots depend on whether those names resolve here)
env -u TANUKI_URL -u KAME_URL -u TANUKI_LINK_URL -u KAME_LINK_URL "$HERE/with-api.sh" bash -c "dom unconfigured \$API"
expect unconfigured tanuki - "http://tanuki.hana-server"
expect unconfigured kame - "http://kame.hana-server"
header_intact unconfigured

# 3. endpoint fails entirely (proxy target is a closed port)
dom failing "$CLOSED"
expect failing risu - "/"
expect failing tanuki unknown "http://tanuki.hana-server"
expect failing kame unknown "http://kame.hana-server"
header_intact failing

# 4. the stub only ever saw health probes from the API, nothing else (no Yahoo, no external hosts in the page)
if grep -v '^/api/health$' "$W/stub.log" | grep -q .; then echo "stub saw unexpected requests"; cat "$W/stub.log"; exit 1; fi

# 5. unit tests of the component (fetch URLs asserted there)
(cd "$ROOT" && pnpm --filter @risu/web test)

# 6. changelog
UNREL="$(sed -n '/^## \[Unreleased\]/,/^## \[0/p' "$ROOT/CHANGELOG.md")"
grep -qi "nav bar" <<<"$UNREL" || { echo "CHANGELOG [Unreleased] does not mention the nav bar"; exit 1; }
echo "risu-web: all scenarios pass"
