#!/usr/bin/env bash
# Switchyard's memory check: runs the image with two machines that report every
# 2 s with what they offer (their state changes each time, so the history is written too), one open
# event stream, and a made-up GitHub (test/fakegithub) with 15 repos, whose last
# 30 days are read meanwhile and where jobs come and go. The database starts with a
# busy month (test/fakehistory), and the use page's 30 days are asked for all the
# time. It fails when the RSS ever exceeds LIMIT_MB, or when a report, the jobs
# or the numbers are missing.
#
#   bash test/rss/run.sh                 (from apps/switchyard; builds the image)
#   BUILD=0 IMAGE=ghcr.io/telperiontech/switchyard:x bash test/rss/run.sh
#
# Env: DURATION (60), LIMIT_MB (64), PORT (17800, and the three after it), BUILD (1), IMAGE.
set -euo pipefail
export MSYS_NO_PATHCONV=1 # Git Bash: keep container paths as they are
cd "$(dirname "$0")/../.."

DURATION=${DURATION:-60}
LIMIT_MB=${LIMIT_MB:-64}
PORT=${PORT:-17800}
IMAGE=${IMAGE:-switchyard-rss:check}
GITHUB_IMAGE=switchyard-rss:fake-github
STEP=2
name=switchyard-rss-$$
password=rss-check-admin-password
stream=

if [ "${BUILD:-1}" = 1 ]; then
  docker build --build-context workspace=../.. --target runtime -t "$IMAGE" .
fi
docker build --build-context workspace=../.. --target fake-github -t "$GITHUB_IMAGE" .
config=$(mktemp test/rss/config.XXXXXX) # a relative path: Git Bash and Docker name others differently

cleanup() {
  [ -z "$stream" ] || kill "$stream" 2>/dev/null || true
  docker rm -fv "$name" "$name-github" >/dev/null 2>&1 || true
  docker volume rm "$name" >/dev/null 2>&1 || true
  docker network rm "$name" >/dev/null 2>&1 || true
  rm -f "$config"
}
trap cleanup EXIT

docker network create "$name" >/dev/null
docker run -d --name "$name-github" --network "$name" -p "127.0.0.1:$((PORT + 3)):7900" "$GITHUB_IMAGE" >/dev/null
cat - examples/switchyard.yaml >"$config" <<'YAML'
github:
  - { owner: acme, app_id: 1, private_key_env: GITHUB_KEY }
YAML
chmod 644 "$config"
GITHUB_KEY=$(openssl genrsa 2048 2>/dev/null) # nobody else knows this key
export GITHUB_KEY

docker create --name "$name" --network "$name" -v "$name:/data" \
  -e GITHUB_KEY -e SWITCHYARD_GITHUB_API="http://$name-github:7900" \
  -p "127.0.0.1:$PORT:7800" -p "127.0.0.1:$((PORT + 1)):7801" -p "127.0.0.1:$((PORT + 2)):7802" \
  -e SWITCHYARD_CONFIG=/switchyard.yaml -e SWITCHYARD_ADMIN_PASSWORD="$password" \
  -e LAPTOP_TOKEN=rss-check-token-of-the-laptop -e DESKTOP_TOKEN=rss-check-token-of-the-desktop \
  "$IMAGE" >/dev/null
docker cp "$config" "$name:/switchyard.yaml" >/dev/null
# The volume has the image's owner since the server's container was created.
docker run --rm -v "$name:/data" --entrypoint /fakehistory "$GITHUB_IMAGE" /data/switchyard.db
docker start "$name" >/dev/null
curl -fsS --retry 20 --retry-delay 1 --retry-all-errors "http://127.0.0.1:$((PORT + 2))/healthz" >/dev/null 2>&1 ||
  { echo "FAIL: the server does not answer"; docker logs "$name"; exit 1; }

curl -sN -u "admin:$password" "http://127.0.0.1:$((PORT + 1))/api/events" >/dev/null &
stream=$!

rss_kb() { docker top "$name" -o pid,rss | awk 'NR == 2 { print $2 }'; }
# A machine with 8 groups, as much as a report may hold.
report() {
  local groups='' i
  for i in 1 2 3 4 5 6 7 8; do
    groups+="${groups:+,}{\"name\":\"group-$i\",\"label\":\"$1-box-$i\",\"offers\":[\"linux\",\"amd64\",\"android\"],\"busy\":$2,\"limit\":8,\"serves\":[{\"scope\":\"acme\",\"ready\":true}]}"
  done
  curl -fsS -H "Authorization: Bearer rss-check-token-of-the-$1" \
    -d "{\"power\":\"ac\",\"busy\":$2,\"capacity\":8,\"version\":\"rss\",\"groups\":[$groups]}" "http://127.0.0.1:$PORT/agent/v1/report"
}
# Fills the list of decisions, with as much text as one may have; more than 5 a second are refused.
decide() {
  local body i
  for ((i = 0; i < 20; i++)); do
    body="{\"repo\":\"acme/app\",\"run_id\":$(($1 * 100 + i)),\"run_attempt\":1,\"runner\":[\"laptop-box-1\"],\"decision\":\"queue\",\"reason\":\"$REASON\"}"
    [ "$i" = 0 ] || echo next
    printf 'url="http://127.0.0.1:%s/decisions"\nwrite-out="%%{http_code}\\n"\ndata="%s"\n' "$((PORT + 2))" "${body//\"/\\\"}"
  done | curl -sS -K -
}
REASON=$(printf 'x%.0s' {1..500})

max_kb=0
echo "sampling RSS for ${DURATION}s (limit ${LIMIT_MB} MB)"
for ((t = STEP; t <= DURATION; t += STEP)); do
  report laptop $((t / STEP % 9))
  report desktop $((t / STEP % 5))
  decided=$(decide "$t")
  use=$(curl -fsS -w ' %{time_total}' -u "admin:$password" "http://127.0.0.1:$((PORT + 1))/api/use?days=30")
  sleep "$STEP"
  kb=$(rss_kb)
  ((kb > max_kb)) && max_kb=$kb
done

jobs=$(curl -fsS -u "admin:$password" "http://127.0.0.1:$((PORT + 1))/api/jobs?pageSize=1")
echo "GitHub requests by answer: $(curl -fsS "http://127.0.0.1:$((PORT + 3))/requests"), finished jobs: $(grep -o '"total":[0-9]*' <<<"$jobs")"
echo "30 days of use, the last answer: $(grep -o '"finished":[0-9]*' <<<"$use" | head -n 1), in ${use##* } s"
status=$(curl -fsS "http://127.0.0.1:$((PORT + 2))/status/laptop.json")
docker logs "$name" 2>&1 | grep -E "level=(WARN|ERROR)" | tail -n 10 || true
awk -v f="$(rss_kb)" -v m="$max_kb" -v l="$LIMIT_MB" -v a="$(uname -m)" \
  'BEGIN { printf "RSS: final %.1f MB, max %.1f MB, limit %d MB (%s)\n", f / 1024, m / 1024, l, a }'

grep -q 204 <<<"$decided" || { echo "FAIL: no decision was taken: $decided"; exit 1; }
grep -q '"laptop-box-8"' <<<"$status" || { echo "FAIL: the groups are not in the status: $status"; exit 1; }
[ "$max_kb" -gt 0 ] && [ "$max_kb" -lt $((LIMIT_MB * 1024)) ] || { echo "FAIL: RSS above ${LIMIT_MB} MB, or not measured"; exit 1; }
grep -q '"capacity":8' <<<"$status" || { echo "FAIL: the last report is not in the status: $status"; exit 1; }
grep -q '"total":[1-9]' <<<"$jobs" || { echo "FAIL: no jobs were read: $jobs"; exit 1; }
grep -q '"finished":[1-9][0-9]\{4\}' <<<"$use" || { echo "FAIL: the use of 30 days lacks the jobs: $use"; exit 1; }
echo PASS
