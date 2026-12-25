#!/usr/bin/env bash
# runner-route: picks the runner for a later job.
#   1. Reads what each target of the profile offers and whether it has room (groups.sh), from
#      its status, the config or the runner list, into one list.
#   2. Takes, of those that offer everything the job needs, the best one (choice.sh): a free
#      group, else a GitHub-hosted runner while the quota has room, else a group to wait for.
#   3. Fails when nothing offers what the job needs.
# The owner is an organization or a personal account (owner.sh); after that, one path.
# Besides 3 it fails only on a missing or invalid config, profile, needs, owner or token.
#
# Inputs (env): INPUT_PROFILE, INPUT_NEEDS, INPUT_CONFIG (else RUNNER_ROUTE_CONFIG), INPUT_TOKEN
# (else RUNNER_ROUTE_TOKEN), INPUT_OWNER (else INPUT_ORG, the old name, else
# GITHUB_REPOSITORY_OWNER), GITHUB_REPOSITORY (a personal account's runners are listed
# per repository), GITHUB_API_URL, GITHUB_RUN_ID and GITHUB_RUN_ATTEMPT (for the report).
# Outputs (GITHUB_OUTPUT): runner (JSON for runs-on), target (a target's or a hosted runner's
# name), group (empty for a hosted runner), decision ("idle", "queue" or "fallback").
set -euo pipefail

src="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=src/lib/log.sh
. "$src/lib/log.sh"
# shellcheck source=src/lib/api.sh
. "$src/lib/api.sh"
# shellcheck source=src/lib/config.sh
. "$src/lib/config.sh"
# shellcheck source=src/lib/needs.sh
. "$src/lib/needs.sh"
# shellcheck source=src/lib/owner.sh
. "$src/lib/owner.sh"
# shellcheck source=src/lib/runners.sh
. "$src/lib/runners.sh"
# shellcheck source=src/lib/status.sh
. "$src/lib/status.sh"
# shellcheck source=src/lib/groups.sh
. "$src/lib/groups.sh"
# shellcheck source=src/lib/quota.sh
. "$src/lib/quota.sh"
# shellcheck source=src/lib/hosted.sh
. "$src/lib/hosted.sh"
# shellcheck source=src/lib/choice.sh
. "$src/lib/choice.sh"
# shellcheck source=src/lib/report.sh
. "$src/lib/report.sh"

command -v jq >/dev/null || die "jq is not installed on this runner"
command -v curl >/dev/null || die "curl is not installed on this runner"

profile="${INPUT_PROFILE:-default}"
token="${INPUT_TOKEN:-${RUNNER_ROUTE_TOKEN:-}}"
owner="${INPUT_OWNER:-${INPUT_ORG:-${GITHUB_REPOSITORY_OWNER:-}}}"
api="${GITHUB_API_URL:-https://api.github.com}"

[ -n "$token" ] || die "no token: set the token input or the RUNNER_ROUTE_TOKEN env variable"
mask "$token"
[ -n "$owner" ] || die "no owner: set the owner input"
needs="$(needs_parse "${INPUT_NEEDS:-}")"

config="$(config_load "${INPUT_CONFIG:-${RUNNER_ROUTE_CONFIG:-}}")"
targets="$(config_profile_targets "$config" "$profile")"

work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
header="$work/auth-header"
api_auth_header "$token" "$header"
scope="$(owner_scope "$api" "$owner" "${GITHUB_REPOSITORY:-}" "$header" "$work")"
log_info "runner-route: $owner is $(jq -r .description <<<"$scope")"
runners_fetch "$(jq -r .runners_url <<<"$scope")" "$(jq -r .name <<<"$scope")" "$header" "$work/runners.json"

log_info "runner-route: profile '$profile' tries: ${targets//$'\n'/, }; the job needs $(jq -r 'join(", ")' <<<"$needs")"

# Every target is read, at the same time: the best match may be the last one.
count=0
while IFS= read -r name; do
  [ -n "$name" ] || continue
  target_groups "$name" "$(jq -c --arg n "$name" '.targets[$n]' <<<"$config")" "$work/runners.json" "$scope" "$work/target-$count" \
    >"$work/target-$count.found" 2>"$work/target-$count.log" &
  count=$((count + 1))
done <<<"$targets"
wait
found=()
for ((i = 0; i < count; i++)); do
  cat "$work/target-$i.log" >&2
  found+=("$work/target-$i.found")
done
groups="$(cat /dev/null "${found[@]+"${found[@]}"}" | jq -sc .)"

hosted="$(jq -c .hosted <<<"$config")"
when_busy="$(jq -r .when_busy <<<"$config")"
# Without a quota nobody knows what a hosted runner costs: when jobs may queue, a busy machine is
# then preferred to it, and it to a machine that is off.
hosted_rank="$(jq 'if .when_busy == "queue" and (has("fallback_quota") | not) then 3.5 else 2 end' <<<"$config")"

room=false
chosen="$(choice_best "$needs" "$groups" "$hosted" false "$hosted_rank")"
# The quota is asked only when no group is free and a hosted runner could take the job.
if [ "$(jq -r '.state // ""' <<<"$chosen")" != free ] \
  && jq -e --argjson needs "$needs" 'any(.[]; $needs - .offers == [])' <<<"$hosted" >/dev/null \
  && hosted_has_room "$scope" "$config" "$api" "$header" "$work"; then
  room=true
  chosen="$(choice_best "$needs" "$groups" "$hosted" "$room" "$hosted_rank")"
fi
choice_log "$needs" "$groups" "$chosen" >&2

# What the choice means, in words and as the `decision` output.
verdict="$(jq -nc --argjson c "$chosen" --argjson groups "$groups" --argjson needs "$needs" --argjson room "$room" --arg when_busy "$when_busy" \
  --argjson quota "$(jq 'has("fallback_quota")' <<<"$config")" --arg missing "$(choice_missing "$needs" "$groups" "$hosted")" '
  ([$groups[] | select(.served and ($needs - .offers == []))]) as $fit
  | (if any($fit[]; .state == "busy") then "all busy" else "no matching machine takes jobs now" end) as $full
  | if $c == null then {decision: "none", reason: $missing}
    elif $c.kind == "group" then
      {free: {decision: "idle", reason: "has room"},
       busy: {decision: "queue", reason: "all busy; queued on \($c.name) (\($c.words))"},
       off: {decision: "queue", reason: "\($full); queued on \($c.name), which is off: the job waits until it is back (\($c.why))"},
       refused: {decision: "queue", warn: true,
         reason: "\($full); queued on \($c.name) although \($c.why): nothing else can take the job, and it may start there at once"}}[$c.state]
    else {decision: "fallback"} +
      (if $room | not then {warn: true, reason: "\($full), and the hosted quota has no room, but nothing else can take the job: GitHub may refuse to start it"}
       elif $quota then {reason: "\($full), and the hosted quota has room"}
       elif $when_busy == "queue" then {reason: "no target has an online runner or capacity to queue on"}
       else {reason: "no target qualifies"} end)
    end')"
decision="$(jq -r .decision <<<"$verdict")"
reason="$(jq -r .reason <<<"$verdict")"
target="$(jq -r '.target // .name // ""' <<<"$chosen")"
group="$(jq -r '.group // ""' <<<"$chosen")"
runner="$(jq -c '.runner' <<<"$chosen")"

case "$decision" in
  idle) log_info "  $(jq -r .name <<<"$chosen"): chosen" ;;
  fallback) log_info "  $reason: $target" ;;
  *) log_info "  $reason" ;;
esac
[ "$(jq -r '.warn // false' <<<"$verdict")" = false ] || log_warn "$reason"

report_decision "$(jq -r .report_url <<<"$config")" "$(jq -nc --argjson runner "$runner" --argjson needs "$needs" \
  --arg repo "${GITHUB_REPOSITORY:-}" --arg run "${GITHUB_RUN_ID:-0}" --arg attempt "${GITHUB_RUN_ATTEMPT:-1}" --arg profile "$profile" \
  --arg target "$target" --arg group "$group" --arg decision "$decision" --arg reason "$reason" '
  {repo: $repo, run_id: ($run | tonumber? // 0), run_attempt: ($attempt | tonumber? // 1), profile: $profile, needs: $needs,
   target: $target, group: $group, runner: ([$runner // empty] | flatten), decision: $decision, reason: $reason[0:500]}')"

[ "$decision" != none ] || die "$reason"
log_info "runner-route: target=$target${group:+ group=$group} runner=$runner decision=$decision"

printf 'runner=%s\ntarget=%s\ngroup=%s\ndecision=%s\n' "$runner" "$target" "$group" "$decision" >>"${GITHUB_OUTPUT:-/dev/stdout}"
if [ -n "${GITHUB_STEP_SUMMARY:-}" ]; then
  # shellcheck disable=SC2016 # backticks are Markdown
  printf 'runner-route: profile `%s` → target `%s` (%s, runs-on `%s`)\n' "$profile" "$target" "$decision" "$runner" >>"$GITHUB_STEP_SUMMARY"
fi
