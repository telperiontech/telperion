# shellcheck shell=bash
# Whether one target of the config qualifies.
#
# A target's room comes from one of two sources, normalized by target_slots into the same
# shape, so the checks below run one path for both:
#   - its status, when the status has a `free` rule (autoscaled runners: jobs get a runner
#     only once assigned, so the runner list shows nothing idle): free = the `free` rule,
#     weight = the `capacity` rule;
#   - else the runner list: free = online, idle runners with its labels, weight = online
#     runners with its labels.

# Prints one tab-separated line for target $2 (its config object, defaults filled in):
#   <free> <weight> <weight, in words> <why no free room> <why no weight>
# Fails, printing why, when its status (needed for the numbers) does not pass. $1 is the
# runner list file, $3 the work directory, $4 the target's name.
target_slots() {
  local runners="$1" target="$2" work="$3" name="$4" with online idle
  if jq -e '(.status // {}) | has("free")' <<<"$target" >/dev/null; then
    target_status "$target" "$work" "$name" || return 1
    target_status_numbers "$target" "$work/status-$name.json" || return 1
  else
    IFS=$'\t' read -r with online idle <<<"$(runners_counts "$runners" "$(jq -c .labels <<<"$target")")"
    jq -rn --argjson with "$with" --argjson online "$online" --argjson idle "$idle" --argjson labels "$(jq -c .labels <<<"$target")" '
      [$idle, $online, "\($online) online runner(s)",
       (if $with == 0 then "no runner has the labels \($labels | join(", "))"
        elif $online == 0 then "its \($with) runner(s) are offline"
        else "its \($online) online runner(s) are busy" end),
       "no online runner"]
      | @tsv'
  fi
}

# For a target with a `free` rule: prints its slots line from the status file $2, the rules
# floored to whole runners. Fails, printing why, when a rule gives no number.
target_status_numbers() {
  local target="$1" body="$2" free capacity
  if ! free="$(jq -er "($(jq -r .status.free <<<"$target")) | numbers | floor" "$body" 2>/dev/null)"; then
    printf 'its status gives no number for the free rule %s\n' "$(jq -r .status.free <<<"$target")"
    return 1
  fi
  if ! capacity="$(jq -er "($(jq -r .status.capacity <<<"$target")) | numbers | floor" "$body" 2>/dev/null)"; then
    printf 'its status gives no number for the capacity rule %s\n' "$(jq -r .status.capacity <<<"$target")"
    return 1
  fi
  printf '%s\t%s\tcapacity %s\tits status shows no free capacity (free %s of %s)\tits status shows no capacity\n' \
    "$free" "$capacity" "$capacity" "$free" "$capacity"
}

# Checks target $2 (its config object, defaults filled in) against the runner list in
# file $1. Prints nothing and succeeds when it has free room and a passing status; else
# prints why not and fails. $3 is the work directory, $4 the target's name.
target_check() {
  local slots free weight words no_free no_weight
  slots="$(target_slots "$@")" || { printf '%s\n' "$slots"; return 1; }
  IFS=$'\t' read -r free weight words no_free no_weight <<<"$slots"
  if [ "$free" -le 0 ]; then
    printf '%s\n' "$no_free"
    return 1
  fi
  target_status "$2" "$3" "$4"
}

# For when_busy "queue": succeeds, printing "<weight>\t<weight, in words>", when target $2
# has a weight above 0 (online runners, or capacity) and a passing status; else prints why
# not and fails. Arguments as for target_check.
target_queue_check() {
  local slots free weight words no_free no_weight
  slots="$(target_slots "$@")" || { printf '%s\n' "$slots"; return 1; }
  IFS=$'\t' read -r free weight words no_free no_weight <<<"$slots"
  if [ "$weight" -le 0 ]; then
    printf '%s\n' "$no_weight"
    return 1
  fi
  target_status "$2" "$3" "$4" || return 1
  printf '%s\t%s\n' "$weight" "$words"
}

# The target's status check (passes when it has no status), done once per run: a second
# call for the same target repeats the first answer instead of asking the endpoints again.
target_status() {
  local target="$1" work="$2" name="$3" reason rc=0
  local cache="$work/status-$name"
  if [ ! -f "$cache.rc" ]; then
    if jq -e 'has("status")' <<<"$target" >/dev/null; then
      reason="$(status_check "$(jq -c .status <<<"$target")" "$cache.json" "$name")" || rc=$?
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
