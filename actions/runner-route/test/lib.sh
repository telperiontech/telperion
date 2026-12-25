# shellcheck shell=bash disable=SC2034,SC2154 # variables shared between the test files
# Helpers of the runner-route tests: a stubbed GitHub API and status endpoints (see
# stub/curl), a runner of the action, and assertions.

API="https://api.example.test"
ORG="acme"
TOKEN="test-token-not-secret"
STATUS_URL="https://status.example.test/status.json"

# Starts a case: a fresh stub directory, no runners, the owner ORG an organization.
case_setup() {
  STUB_DIR="$(mktemp -d)"
  export STUB_DIR
  : >"$STUB_DIR/routes"
  : >"$STUB_DIR/calls"
  RUNNERS='[]'
  unset RUNNER_ROUTE_CONFIG RUNNER_ROUTE_TOKEN
  OWNER="$ORG"
  REPO="$ORG/app"
  RUNNERS_URL="$API/orgs/$ORG/actions/runners"
  USAGE_URL_BASE="$API/organizations/$ORG/settings/billing/usage"
  PUBLIC_REPOS_URL="$API/orgs/$ORG/repos?type=public"
  jq -n --arg l "$ORG" '{login: $l, type: "Organization"}' >"$STUB_DIR/owner.json"
  route "$API/users/$ORG" owner.json
}

# as_user <login> <repo>: the owner is a personal account, the workflow runs in <login>/<repo>.
as_user() {
  OWNER="$1"
  REPO="$1/$2"
  RUNNERS_URL="$API/repos/$REPO/actions/runners"
  USAGE_URL_BASE="$API/users/$1/settings/billing/usage"
  PUBLIC_REPOS_URL="$API/users/$1/repos?type=owner"
  jq -n --arg l "$1" '{login: $l, type: "User"}' >"$STUB_DIR/user-$1.json"
  route "$API/users/$1" "user-$1.json"
}

case_teardown() {
  rm -rf "$STUB_DIR"
}

# route <url> <answer> [<code>]: see stub/curl.
route() {
  printf '%s\n' "$*" >>"$STUB_DIR/routes"
}

# runner <name> <online|offline> <idle|busy> <label>...: adds a runner to the next API answer.
runner() {
  local name="$1" status="$2" busy="$3"
  shift 3
  RUNNERS="$(jq -c --arg n "$name" --arg s "$status" --argjson b "$([ "$busy" = busy ] && echo true || echo false)" \
    '. + [{id: (length + 1), name: $n, os: "Linux", status: $s, busy: $b, labels: ($ARGS.positional | map({name: .}))}]' \
    --args "$@" <<<"$RUNNERS")"
}

# Serves the runners added so far as the API's pages, $1 runners a page (default 100).
serve_runners() {
  local size="${1:-100}" total pages page
  total="$(jq length <<<"$RUNNERS")"
  pages=$(((total + size - 1) / size))
  [ "$pages" -gt 0 ] || pages=1
  for ((page = 1; page <= pages; page++)); do
    jq --argjson size "$size" --argjson page "$page" \
      '{total_count: length, runners: .[(($page - 1) * $size):($page * $size)]}' <<<"$RUNNERS" >"$STUB_DIR/runners-$page.json"
    route "$RUNNERS_URL?per_page=100&page=$page" "runners-$page.json"
  done
}

# status <age in seconds> [<extra JSON fields>]: serves a status written <age> seconds ago at STATUS_URL.
status() {
  local extra="${2:-}"
  [ -n "$extra" ] || extra='{}'
  jq -n --argjson t "$(($(date +%s) - $1))" --argjson extra "$extra" '{time: $t} + $extra' >"$STUB_DIR/status.json"
  route "$STATUS_URL" status.json
}

# run_action [VAR=value ...]: runs the action as outside Actions (no masking, no step
# summary, even when the tests themselves run in a workflow) with the fixture config and test token,
# overridable by the arguments. Sets $rc, $log (stdout and stderr) and the outputs
# $out_runner, $out_target, $out_group, $out_decision.
run_action() {
  local output="$STUB_DIR/github-output"
  : >"$output"
  rc=0
  log="$(env \
    GITHUB_ACTIONS= GITHUB_STEP_SUMMARY= GITHUB_API_URL="$API" GITHUB_OUTPUT="$output" \
    GITHUB_REPOSITORY_OWNER="$OWNER" GITHUB_REPOSITORY="$REPO" \
    INPUT_PROFILE=default INPUT_CONFIG="$FIXTURES/config.json" INPUT_TOKEN="$TOKEN" INPUT_OWNER="" INPUT_ORG="" INPUT_NEEDS="" \
    "$@" bash "$ACTION_SRC/route.sh" 2>&1)" || rc=$?
  out_runner="$(sed -n 's/^runner=//p' "$output")"
  out_target="$(sed -n 's/^target=//p' "$output")"
  out_group="$(sed -n 's/^group=//p' "$output")"
  out_decision="$(sed -n 's/^decision=//p' "$output")"
}

fail() {
  printf '    FAIL: %s\n' "$*"
  printf '    log:\n      %s\n' "${log//$'\n'/$'\n'      }"
  CASE_FAILED=1
}

assert_eq() {
  [ "$2" = "$3" ] || fail "$1: expected [$3], got [$2]"
}

# assert_chosen <target> <runner JSON> [<decision>]
assert_chosen() {
  assert_eq "exit code" "$rc" 0
  assert_eq "target" "$out_target" "$1"
  assert_eq "runner" "$out_runner" "$2"
  [ -z "${3:-}" ] || assert_eq "decision" "$out_decision" "$3"
}

# queue_config [<fallback_quota JSON>]: the fixture config with when_busy "queue" (and the
# quota), as $STUB_DIR/config.json, for run_action INPUT_CONFIG="$STUB_DIR/config.json".
queue_config() {
  jq --argjson quota "${1:-null}" '.when_busy = "queue" | if $quota then .fallback_quota = $quota else . end' \
    "$FIXTURES/config.json" >"$STUB_DIR/config.json"
}

# usage_item <repo> <sku> <minutes> <USD per minute>: one line of a billing usage report.
usage_item() {
  jq -nc --arg r "$1" --arg s "$2" --argjson q "$3" --argjson p "$4" \
    '{date: "2026-01-01T00:00:00Z", product: "actions", sku: $s, quantity: $q, unitType: "Minutes",
      pricePerUnit: $p, grossAmount: ($q * $p), discountAmount: ($q * $p), netAmount: 0,
      organizationName: "acme", repositoryName: $r}'
}

# serve_usage <item JSON>...: this month's billing usage report.
serve_usage() {
  jq -s '{usageItems: .}' <<<"$*" >"$STUB_DIR/usage.json"
  route "$USAGE_URL_BASE?year=$(date -u +%Y)&month=$((10#$(date -u +%m)))" usage.json
}

# serve_public_repos <name>...: the owner's public repositories, 100 a page.
serve_public_repos() {
  local all page=1 count
  all="$(jq -nc '$ARGS.positional | map({name: ., private: false, visibility: "public"})' --args "$@")"
  count="$(jq length <<<"$all")"
  while :; do
    jq --argjson p "$page" '.[(($p - 1) * 100):($p * 100)]' <<<"$all" >"$STUB_DIR/public-$page.json"
    route "$PUBLIC_REPOS_URL&per_page=100&page=$page" "public-$page.json"
    [ $((page * 100)) -le "$count" ] || break
    page=$((page + 1))
  done
}

assert_failed_with() {
  assert_eq "exit code" "$rc" 1
  grep -qF -- "$1" <<<"$log" || fail "log lacks [$1]"
}

assert_log() {
  grep -qF -- "$1" <<<"$log" || fail "log lacks [$1]"
}

assert_no_log() {
  ! grep -qF -- "$1" <<<"$log" || fail "log has [$1]"
}
