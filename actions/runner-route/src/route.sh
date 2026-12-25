#!/usr/bin/env bash
# runner-route: picks the runner for a later job.
#   1. The first target of the profile, in order, with free room and, when it has a status
#      endpoint, a fresh status (from its url, else a backup) passing its accept rule ("idle"). Free room is an online,
#      idle self-hosted runner carrying all its labels, or, when its status has a `free`
#      rule (autoscaled runners), that rule above 0.
#   2. Else, with when_busy "fallback" (the default): the config's fallback.
#   3. With when_busy "queue": the fallback while the owner's hosted quota (fallback_quota)
#      has room; else the target, of those with a passing status, with the largest weight
#      (online runners, or the status's `capacity` rule; a tie goes to profile order), even
#      though they are all busy: GitHub queues the job there ("queue"). No such target:
#      the fallback.
# The owner is an organization or a personal account (owner.sh); after that, one path.
# Fails only on a missing or invalid config, profile, owner or token.
#
# Inputs (env): INPUT_PROFILE, INPUT_CONFIG (else RUNNER_ROUTE_CONFIG), INPUT_TOKEN (else
# RUNNER_ROUTE_TOKEN), INPUT_OWNER (else INPUT_ORG, the old name, else
# GITHUB_REPOSITORY_OWNER), GITHUB_REPOSITORY (a personal account's runners are listed
# per repository), GITHUB_API_URL.
# Outputs (GITHUB_OUTPUT): runner (JSON for runs-on), target (name or "fallback"),
# decision ("idle", "queue" or "fallback").
set -euo pipefail

src="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=src/lib/log.sh
. "$src/lib/log.sh"
# shellcheck source=src/lib/api.sh
. "$src/lib/api.sh"
# shellcheck source=src/lib/config.sh
. "$src/lib/config.sh"
# shellcheck source=src/lib/owner.sh
. "$src/lib/owner.sh"
# shellcheck source=src/lib/runners.sh
. "$src/lib/runners.sh"
# shellcheck source=src/lib/status.sh
. "$src/lib/status.sh"
# shellcheck source=src/lib/target.sh
. "$src/lib/target.sh"
# shellcheck source=src/lib/quota.sh
. "$src/lib/quota.sh"

command -v jq >/dev/null || die "jq is not installed on this runner"
command -v curl >/dev/null || die "curl is not installed on this runner"

profile="${INPUT_PROFILE:-default}"
token="${INPUT_TOKEN:-${RUNNER_ROUTE_TOKEN:-}}"
owner="${INPUT_OWNER:-${INPUT_ORG:-${GITHUB_REPOSITORY_OWNER:-}}}"
api="${GITHUB_API_URL:-https://api.github.com}"

[ -n "$token" ] || die "no token: set the token input or the RUNNER_ROUTE_TOKEN env variable"
mask "$token"
[ -n "$owner" ] || die "no owner: set the owner input"

config="$(config_load "${INPUT_CONFIG:-${RUNNER_ROUTE_CONFIG:-}}")"
targets="$(config_profile_targets "$config" "$profile")"

work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
header="$work/auth-header"
api_auth_header "$token" "$header"
scope="$(owner_scope "$api" "$owner" "${GITHUB_REPOSITORY:-}" "$header" "$work")"
log_info "runner-route: $owner is $(jq -r .description <<<"$scope")"
runners_fetch "$(jq -r .runners_url <<<"$scope")" "$(jq -r .name <<<"$scope")" "$header" "$work/runners.json"

target_json() {
  jq -c --arg n "$1" '.targets[$n]' <<<"$config"
}

log_info "runner-route: profile '$profile' tries: ${targets//$'\n'/, }"
chosen="fallback"
decision="fallback"
why="no target qualifies"
while IFS= read -r name; do
  [ -n "$name" ] || continue
  if reason="$(target_check "$work/runners.json" "$(target_json "$name")" "$work" "$name")"; then
    chosen="$name"
    decision="idle"
    log_info "  $name: chosen"
    break
  fi
  log_info "  $name: skipped, $reason"
done <<<"$targets"

if [ "$decision" = "fallback" ] && [ "$(jq -r .when_busy <<<"$config")" = "queue" ]; then
  best="" best_weight=0 best_words=""
  while IFS= read -r name; do
    [ -n "$name" ] || continue
    if found="$(target_queue_check "$work/runners.json" "$(target_json "$name")" "$work" "$name")"; then
      IFS=$'\t' read -r weight words <<<"$found"
      if [ "$weight" -gt "$best_weight" ]; then
        best="$name"
        best_weight="$weight"
        best_words="$words"
      fi
    fi
  done <<<"$targets"

  if [ -z "$best" ]; then
    why="no target has an online runner or capacity to queue on"
  elif jq -e 'has("fallback_quota")' <<<"$config" >/dev/null \
    && quota_has_room "$scope" "$(jq -c .fallback_quota <<<"$config")" "$header" "$work"; then
    why="all busy, and the hosted quota has room"
  else
    chosen="$best"
    decision="queue"
    log_info "  all busy; queued on $best ($best_words)"
  fi
fi

if [ "$chosen" = "fallback" ]; then
  runner="$(jq -c .fallback <<<"$config")"
  log_info "  $why: fallback"
else
  runner="$(jq -c .labels <<<"$(target_json "$chosen")")"
fi
log_info "runner-route: target=$chosen runner=$runner decision=$decision"

printf 'runner=%s\ntarget=%s\ndecision=%s\n' "$runner" "$chosen" "$decision" >>"${GITHUB_OUTPUT:-/dev/stdout}"
if [ -n "${GITHUB_STEP_SUMMARY:-}" ]; then
  # shellcheck disable=SC2016 # backticks are Markdown
  printf 'runner-route: profile `%s` → target `%s` (%s, runs-on `%s`)\n' "$profile" "$chosen" "$decision" "$runner" >>"$GITHUB_STEP_SUMMARY"
fi
