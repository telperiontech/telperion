#!/usr/bin/env bash
# The screenshots in the README (docs/images): runs the image against the fake
# platforms with the demo catalog (test/fakeplatform -catalog demo), waits for
# the first new versions to move through their chains, starts the
# design-system recipe and captures the UI with Playwright (capture.mjs).
#
#   bash test/screenshots/run.sh         (from apps/beacon; builds both images)
#   BUILD=0 bash test/screenshots/run.sh
#
# Env: SETTLE (seconds before the capture, 100), PORT (17702), BUILD (1), IMAGE, FAKE_IMAGE.
set -euo pipefail
export MSYS_NO_PATHCONV=1 # Git Bash: keep container paths as they are
cd "$(dirname "$0")/../.."

SETTLE=${SETTLE:-100}
PORT=${PORT:-17702}
IMAGE=${IMAGE:-beacon-shots:local}
FAKE_IMAGE=${FAKE_IMAGE:-beacon-fakeplatform:local}
PASSWORD=demo-admin-password
name=beacon-shots-$$

if [ "${BUILD:-1}" = 1 ]; then
  docker build --build-context workspace=../.. --target runtime -t "$IMAGE" .
  docker build --build-context workspace=../.. --target fakeplatform -t "$FAKE_IMAGE" .
fi

cleanup() {
  docker rm -fv "$name-beacon" "$name-fake" >/dev/null 2>&1 || true
  docker network rm "$name" >/dev/null 2>&1 || true
  docker volume rm "$name" >/dev/null 2>&1 || true
}
trap cleanup EXIT

docker network create "$name" >/dev/null
docker run -d --name "$name-fake" --network "$name" --network-alias fake \
  -v "$name:/shared" "$FAKE_IMAGE" -catalog demo -period 30m >/dev/null
for _ in $(seq 30); do
  docker logs "$name-fake" 2>&1 | grep -q "fakeplatform on" && break
  sleep 1
done

docker run -d --name "$name-beacon" --network "$name" -p "127.0.0.1:$PORT:7701" \
  -v "$name:/shared:ro" \
  -e BEACON_CONFIG=/shared/beacon.yaml -e BEACON_ADMIN_PASSWORD="$PASSWORD" \
  -e COOLIFY_TOKEN=fake-coolify-token \
  -e BEACON_POLL_HOT=5s -e BEACON_POLL_WARM=15s -e BEACON_POLL_COLD=30s \
  "$IMAGE" >/dev/null

echo "letting the demo catalog move for ${SETTLE}s"
sleep "$SETTLE"

# From the workspace root, where node finds playwright
cd ../..
BASE="http://127.0.0.1:$PORT" PASSWORD="$PASSWORD" OUT=apps/beacon/docs/images node apps/beacon/test/screenshots/capture.mjs
