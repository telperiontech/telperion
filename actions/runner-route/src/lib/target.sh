# shellcheck shell=bash
# Whether one target of the config qualifies.

# Checks target $2 (its config object, defaults filled in) against the runner list in
# file $1. Prints nothing and succeeds when it has an idle runner and a passing status;
# else prints why not and fails. $3 is the work directory, $4 the target's name.
target_check() {
  local runners="$1" target="$2" work="$3" name="$4"
  runners_check "$runners" "$(jq -c .labels <<<"$target")" || return 1
  target_status "$target" "$work" "$name"
}

# For when_busy "queue": succeeds, printing its number of online runners, when target $2
# has at least one online runner (busy or not) and a passing status; else prints why not
# and fails. Arguments as for target_check.
target_queue_check() {
  local runners="$1" target="$2" work="$3" name="$4" online
  online="$(runners_online "$runners" "$(jq -c .labels <<<"$target")")"
  if [ "$online" -eq 0 ]; then
    printf 'no online runner\n'
    return 1
  fi
  target_status "$target" "$work" "$name" || return 1
  printf '%s\n' "$online"
}

# The target's status check (passes when it has no status), done once per run: a second
# call for the same target repeats the first answer instead of asking the endpoint again.
target_status() {
  local target="$1" work="$2" name="$3" reason rc=0
  local cache="$work/status-$name"
  if [ ! -f "$cache.rc" ]; then
    if jq -e 'has("status")' <<<"$target" >/dev/null; then
      reason="$(status_check "$(jq -c .status <<<"$target")" "$cache.json")" || rc=$?
    else
      reason=""
    fi
    printf '%s' "$reason" >"$cache.reason"
    printf '%s' "$rc" >"$cache.rc"
  fi
  if [ -s "$cache.reason" ]; then
    cat "$cache.reason"
    printf '\n'
  fi
  return "$(cat "$cache.rc")"
}
