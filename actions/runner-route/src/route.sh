#!/usr/bin/env bash
# runner-route: picks the runner for a later job. Walks the profile's targets in order and
# takes the first one that has an online, idle self-hosted runner with all its labels and,
# when the target has a status endpoint, a fresh status that passes its accept rule.
# No target qualifies → the config's fallback. Fails only on a missing or invalid config,
# profile or token.
#
# Inputs (env): INPUT_PROFILE, INPUT_CONFIG (else RUNNER_ROUTE_CONFIG), INPUT_TOKEN (else
# RUNNER_ROUTE_TOKEN), INPUT_ORG (else GITHUB_REPOSITORY_OWNER), GITHUB_API_URL.
# Outputs (GITHUB_OUTPUT): runner (JSON for runs-on), target (name or "fallback").
set -euo pipefail

src="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=src/lib/log.sh
. "$src/lib/log.sh"
# shellcheck source=src/lib/config.sh
. "$src/lib/config.sh"
# shellcheck source=src/lib/runners.sh
. "$src/lib/runners.sh"
# shellcheck source=src/lib/status.sh
. "$src/lib/status.sh"
# shellcheck source=src/lib/target.sh
. "$src/lib/target.sh"

command -v jq >/dev/null || die "jq is not installed on this runner"
command -v curl >/dev/null || die "curl is not installed on this runner"

profile="${INPUT_PROFILE:-default}"
token="${INPUT_TOKEN:-${RUNNER_ROUTE_TOKEN:-}}"
org="${INPUT_ORG:-${GITHUB_REPOSITORY_OWNER:-}}"
api="${GITHUB_API_URL:-https://api.github.com}"

[ -n "$token" ] || die "no token: set the token input or the RUNNER_ROUTE_TOKEN env variable"
mask "$token"
[ -n "$org" ] || die "no org: set the org input"

config="$(config_load "${INPUT_CONFIG:-${RUNNER_ROUTE_CONFIG:-}}")"
targets="$(config_profile_targets "$config" "$profile")"

work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
runners_fetch "$api" "$org" "$token" "$work/runners.json"

log_info "runner-route: profile '$profile' tries: ${targets//$'\n'/, }"
chosen="fallback"
runner="$(jq -c .fallback <<<"$config")"
while IFS= read -r name; do
  [ -n "$name" ] || continue
  target="$(jq -c --arg n "$name" '.targets[$n]' <<<"$config")"
  if reason="$(target_check "$work/runners.json" "$target" "$work" "$name")"; then
    chosen="$name"
    runner="$(jq -c .labels <<<"$target")"
    log_info "  $name: chosen"
    break
  fi
  log_info "  $name: skipped, $reason"
done <<<"$targets"

[ "$chosen" != "fallback" ] || log_info "  no target qualifies: fallback"
log_info "runner-route: target=$chosen runner=$runner"

printf 'runner=%s\ntarget=%s\n' "$runner" "$chosen" >>"${GITHUB_OUTPUT:-/dev/stdout}"
if [ -n "${GITHUB_STEP_SUMMARY:-}" ]; then
  # shellcheck disable=SC2016 # backticks are Markdown
  printf 'runner-route: profile `%s` → target `%s` (runs-on `%s`)\n' "$profile" "$chosen" "$runner" >>"$GITHUB_STEP_SUMMARY"
fi
