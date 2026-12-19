#!/usr/bin/env bash
# Runs the runner-route tests: every test_* function of cases/*.sh, each against a fresh
# stubbed GitHub API and status endpoint. Needs bash, jq and awk; no network.
#   bash actions/runner-route/test/run.sh [<name filter>]
set -uo pipefail

TEST_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck disable=SC2034 # ACTION_SRC and FIXTURES are read by lib.sh and the cases
ACTION_SRC="$(cd "$TEST_DIR/../src" && pwd)"
# shellcheck disable=SC2034
FIXTURES="$TEST_DIR/fixtures"
FILTER="${1:-}"

STUB_BIN="$(mktemp -d)"
trap 'rm -rf "$STUB_BIN"' EXIT
cp "$TEST_DIR/stub/curl" "$STUB_BIN/curl"
case "$(uname -s)" in
  MINGW* | MSYS* | CYGWIN*)
    REAL_JQ="$(command -v jq)"
    export REAL_JQ
    cp "$TEST_DIR/stub/jq-windows" "$STUB_BIN/jq"
    ;;
esac
chmod +x "$STUB_BIN"/*
export PATH="$STUB_BIN:$PATH"

# shellcheck source=test/lib.sh
. "$TEST_DIR/lib.sh"
for file in "$TEST_DIR"/cases/*.sh; do
  # shellcheck source=/dev/null
  . "$file"
done

passed=0 failed=0
for test in $(declare -F | awk '{ print $3 }' | grep '^test_' | grep -- "$FILTER"); do
  CASE_FAILED=0
  case_setup
  "$test"
  case_teardown
  if [ "$CASE_FAILED" -eq 0 ]; then
    passed=$((passed + 1))
    printf 'ok   %s\n' "$test"
  else
    failed=$((failed + 1))
    printf 'FAIL %s\n' "$test"
  fi
done

printf '\n%s passed, %s failed\n' "$passed" "$failed"
[ "$failed" -eq 0 ]
