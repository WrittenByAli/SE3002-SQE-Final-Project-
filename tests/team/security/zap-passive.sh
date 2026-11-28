#!/usr/bin/env bash
# OWASP ZAP passive scan of both workflows: proxies the Playwright tests through ZAP.
# Passive only: no spider and no active scan. The app must be seeded first (run.sh env-reset).
# Usage (repo root, Git Bash):  bash tests/team/security/zap-passive.sh <output-dir>
set -euo pipefail
export MSYS_NO_PATHCONV=1

OUT="${1:?usage: zap-passive.sh <output-dir>}"
IMAGE="zaproxy/zap-stable:2.16.1"
NAME="sqe-zap"
API="http://127.0.0.1:8090"
KEY="$(python -c 'import secrets; print(secrets.token_hex(16))')"
mkdir -p "$OUT"

cleanup() { docker rm -f "$NAME" >/dev/null 2>&1; }
trap cleanup EXIT

# Published on 127.0.0.1 only; the API also needs the per-run key.
docker run -d --name "$NAME" -p 127.0.0.1:8090:8090 "$IMAGE" zap.sh -daemon -host 0.0.0.0 -port 8090 \
  -config api.key="$KEY" -config 'api.addrs.addr.name=.*' -config api.addrs.addr.regex=true >/dev/null

echo "Waiting for ZAP..."
ready=""
for _ in $(seq 1 90); do
  if curl -sf -m 5 "$API/JSON/core/view/version/?apikey=$KEY" >"$OUT/zap-version.json"; then ready=yes; break; fi
  sleep 3
done
[[ -n "$ready" ]] || { echo "ZAP did not start"; docker logs --tail 40 "$NAME"; exit 1; }

# Inside the container "localhost:8081" must reach the app on the Docker host.
docker exec -d "$NAME" python3 -c '
import socket, threading
def pipe(a, b):
    try:
        while data := a.recv(65536):
            b.sendall(data)
    except OSError:
        pass
    finally:
        for s in (a, b):
            try: s.shutdown(socket.SHUT_RDWR)
            except OSError: pass
server = socket.create_server(("127.0.0.1", 8081))
while True:
    client, _ = server.accept()
    upstream = socket.create_connection(("host.docker.internal", 8081))
    threading.Thread(target=pipe, args=(client, upstream), daemon=True).start()
    threading.Thread(target=pipe, args=(upstream, client), daemon=True).start()
'
sleep 2

# Test results are recorded but do not stop the scan; the exit code is saved next to the report.
status=0
SQE_PROXY="$API" bash tests/team/run.sh e2e tests/usability tests/uc-a1 tests/uc-a2 security/access-matrix \
  >"$OUT/playwright-through-zap.raw" 2>&1 || status=$?
grep -v 'indp_' "$OUT/playwright-through-zap.raw" >"$OUT/playwright-through-zap.txt"
rm "$OUT/playwright-through-zap.raw"
echo "playwright exit code: $status (lines containing API tokens are removed)" | tee -a "$OUT/playwright-through-zap.txt"

for _ in $(seq 1 60); do
  left="$(curl -sf "$API/JSON/pscan/view/recordsToScan/?apikey=$KEY" | python -c 'import json,sys; print(json.load(sys.stdin)["recordsToScan"])')"
  [[ "$left" == "0" ]] && break
  sleep 2
done

curl -sf "$API/JSON/core/view/numberOfMessages/?apikey=$KEY&baseurl=http://localhost:8081" >"$OUT/zap-message-count.json"
curl -sf "$API/OTHER/core/other/htmlreport/?apikey=$KEY" >"$OUT/zap-report.html"
curl -sf "$API/OTHER/core/other/jsonreport/?apikey=$KEY" >"$OUT/zap-report.json"
echo "Reports written to $OUT"
