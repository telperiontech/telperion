#!/usr/bin/env bash
# Switchyard's memory check: runs the image with two machines that report every
# 2 s (their state changes each time, so the history is written too) and one
# open event stream, and fails when the RSS ever exceeds LIMIT_MB or a report
# is not in the status answer.
#
#   bash test/rss/run.sh                 (from apps/switchyard; builds the image)
#   BUILD=0 IMAGE=ghcr.io/telperiontech/switchyard:x bash test/rss/run.sh
#
# Env: DURATION (60), LIMIT_MB (64), PORT (17800, and the two after it), BUILD (1), IMAGE.
set -euo pipefail
export MSYS_NO_PATHCONV=1 # Git Bash: keep container paths as they are
cd "$(dirname "$0")/../.."

DURATION=${DURATION:-60}
LIMIT_MB=${LIMIT_MB:-64}
PORT=${PORT:-17800}
IMAGE=${IMAGE:-switchyard-rss:check}
STEP=2
name=switchyard-rss-$$
password=rss-check-admin-password
stream=

if [ "${BUILD:-1}" = 1 ]; then
  docker build --build-context workspace=../.. --target runtime -t "$IMAGE" .
fi

cleanup() {
  [ -z "$stream" ] || kill "$stream" 2>/dev/null || true
  docker rm -fv "$name" >/dev/null 2>&1 || true
}
trap cleanup EXIT

docker create --name "$name" \
  -p "127.0.0.1:$PORT:7800" -p "127.0.0.1:$((PORT + 1)):7801" -p "127.0.0.1:$((PORT + 2)):7802" \
  -e SWITCHYARD_CONFIG=/switchyard.yaml -e SWITCHYARD_ADMIN_PASSWORD="$password" \
  -e LAPTOP_TOKEN=rss-check-token-of-the-laptop -e DESKTOP_TOKEN=rss-check-token-of-the-desktop \
  "$IMAGE" >/dev/null
docker cp examples/switchyard.yaml "$name:/switchyard.yaml" >/dev/null
docker start "$name" >/dev/null
curl -fsS --retry 20 --retry-delay 1 --retry-all-errors "http://127.0.0.1:$((PORT + 2))/healthz" >/dev/null 2>&1 ||
  { echo "FAIL: the server does not answer"; docker logs "$name"; exit 1; }

curl -sN -u "admin:$password" "http://127.0.0.1:$((PORT + 1))/api/events" >/dev/null &
stream=$!

rss_kb() { docker top "$name" -o pid,rss | awk 'NR == 2 { print $2 }'; }
report() {
  curl -fsS -H "Authorization: Bearer rss-check-token-of-the-$1" \
    -d "{\"power\":\"ac\",\"busy\":$2,\"capacity\":8,\"version\":\"rss\"}" "http://127.0.0.1:$PORT/agent/v1/report"
}

max_kb=0
echo "sampling RSS for ${DURATION}s (limit ${LIMIT_MB} MB)"
for ((t = STEP; t <= DURATION; t += STEP)); do
  report laptop $((t / STEP % 9))
  report desktop $((t / STEP % 5))
  sleep "$STEP"
  kb=$(rss_kb)
  ((kb > max_kb)) && max_kb=$kb
done

status=$(curl -fsS "http://127.0.0.1:$((PORT + 2))/status/laptop.json")
docker logs "$name" 2>&1 | grep -E "level=(WARN|ERROR)" | tail -n 10 || true
awk -v f="$(rss_kb)" -v m="$max_kb" -v l="$LIMIT_MB" -v a="$(uname -m)" \
  'BEGIN { printf "RSS: final %.1f MB, max %.1f MB, limit %d MB (%s)\n", f / 1024, m / 1024, l, a }'

[ "$max_kb" -gt 0 ] && [ "$max_kb" -lt $((LIMIT_MB * 1024)) ] || { echo "FAIL: RSS above ${LIMIT_MB} MB, or not measured"; exit 1; }
grep -q '"capacity":8' <<<"$status" || { echo "FAIL: the last report is not in the status: $status"; exit 1; }
echo PASS
