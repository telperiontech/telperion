#!/bin/bash
# Builds the image and tests it: lint, unit tests (in the image, so with its Node) and the integration test against Docker.
#   TEST_IMAGE            the tag to build and test (default: telperiontech/dev-containers:test)
#   SKIP_INTEGRATION=true only lint and unit tests
set -euo pipefail
export MSYS_NO_PATHCONV=1

cd "$(dirname "$0")"
image="${TEST_IMAGE:-telperiontech/dev-containers:test}"
here=$(cygpath -m "$PWD" 2>/dev/null || pwd)

docker build --tag "$image" .

docker run --rm --volume "$here/image/bin:/bin-to-check:ro" koalaman/shellcheck:v0.11.0 --severity=warning \
	/bin-to-check/confine-network /bin-to-check/run-app /bin-to-check/build-dependencies /bin-to-check/dev-container-only

docker run --rm --network none --volume "$here/test:/opt/dev-containers/test:ro" "$image" \
	node --test '/opt/dev-containers/test/unit/*.test.mjs'

if [ "${SKIP_INTEGRATION:-false}" != true ]; then
	DEV_CONTAINERS_IMAGE="$image" node --test test/integration/containers.test.mjs
fi
